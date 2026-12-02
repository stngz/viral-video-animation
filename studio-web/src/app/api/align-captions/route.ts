import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { audioDataUrl, script, durationSec } = (await req.json()) as {
      audioDataUrl: string;
      script: string;
      durationSec: number;
    };

    if (!audioDataUrl?.startsWith("data:audio/")) {
      return NextResponse.json({ error: "Generated audio is required before aligning captions." }, { status: 400 });
    }
    const b64 = audioDataUrl.split(",")[1];
    const cleanScript = script.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

    const prompt = `Listen closely to this voiceover audio (exact duration: ${durationSec}s).
Spoken script:
---
${cleanScript}
---
Return ONLY valid JSON:
{
  "captions": [
    { "startSec": 0.0, "endSec": 1.8, "text": "UPPERCASE 3-5 WORD CHUNK", "accent": "KEY WORD" }
  ]
}
Rules:
- Cover every spoken word chronologically from 0.0 to ${durationSec}s.
- Keep each chunk to 3 to 6 short words (clean display numerals like "10 PM", "95%", "shekin.app").
- Timestamps must be monotonic and tightly synced to the actual spoken audio.`;

    const { json } = await callGeminiWithFallback(
      ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
      {
        contents: [
          {
            parts: [
              { inlineData: { mimeType: "audio/wav", data: b64 } },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      },
      25_000
    );

    const parsed = JSON.parse(json?.candidates?.[0]?.content?.parts?.[0]?.text || '{"captions":[]}');
    const captions = (parsed.captions || []).map(
      (c: { startSec: number; endSec: number; text: string; accent?: string }) => ({
        startF: Math.max(0, Math.round((c.startSec || 0) * 30)),
        endF: Math.max(1, Math.round((c.endSec || 0.5) * 30)),
        text: String(c.text || "").toUpperCase(),
        accent: c.accent ? String(c.accent).toUpperCase() : "",
      })
    );

    return NextResponse.json({ captions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Caption alignment failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
