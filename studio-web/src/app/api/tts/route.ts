import { NextRequest, NextResponse } from "next/server";
import { getGeminiApiKey, pcmToWavBuffer } from "@/lib/gemini";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { script, voice = "Orus", stylePrompt } = (await req.json()) as {
      script: string;
      voice?: string;
      stylePrompt?: string;
    };

    if (!script?.trim()) {
      return NextResponse.json({ error: "Script text is required." }, { status: 400 });
    }

    const apiKey = getGeminiApiKey();
    const instruction =
      stylePrompt?.trim() ||
      "Read in a warm, confident, crisp modern commercial-storyteller voice at a natural engaging pace. Honor the emotional tone cues in angle brackets without reading the bracketed tags aloud.";

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${instruction}\n\n${script.trim()}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Gemini TTS failed (${res.status}): ${errText.slice(0, 320)}` },
        { status: res.status }
      );
    }

    const json = await res.json();
    const part = json?.candidates?.[0]?.content?.parts?.find(
      (p: { inlineData?: { data?: string } }) => p.inlineData?.data
    );
    if (!part) {
      return NextResponse.json({ error: "Gemini TTS returned no audio data." }, { status: 500 });
    }

    const mime: string = part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";
    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const rawBytes = Buffer.from(part.inlineData.data, "base64");
    const isAlreadyWav = rawBytes.subarray(0, 4).toString("ascii") === "RIFF";
    const wavBuf = isAlreadyWav ? rawBytes : pcmToWavBuffer(rawBytes, sampleRate, 1, 16);

    const dataBytes = Math.max(0, wavBuf.length - 44);
    const durationSec = Number((dataBytes / (sampleRate * 2)).toFixed(2));

    return NextResponse.json({
      audioDataUrl: `data:audio/wav;base64,${wavBuf.toString("base64")}`,
      durationSec,
      sampleRate,
      voice,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Voiceover generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
