import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { kind, youtubeUrl, imageDataUrl, notes } = body as {
      kind: "youtube" | "image";
      youtubeUrl?: string;
      imageDataUrl?: string;
      notes?: string;
    };

    const parts: Record<string, unknown>[] = [];

    if (kind === "youtube") {
      if (!youtubeUrl || !/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtubeUrl.trim())) {
        return NextResponse.json({ error: "Please provide a valid public YouTube URL." }, { status: 400 });
      }
      parts.push({
        fileData: {
          mimeType: "video/mp4",
          fileUri: youtubeUrl.trim(),
        },
      });
    } else if (kind === "image") {
      if (!imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
        return NextResponse.json({ error: "Please upload a valid image file." }, { status: 400 });
      }
      const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return NextResponse.json({ error: "Malformed image data URL." }, { status: 400 });
      }
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    } else {
      return NextResponse.json({ error: "Invalid reference kind." }, { status: 400 });
    }

    parts.push({
      text: `Analyze this ${kind === "youtube" ? "YouTube video" : "visual texture/style reference"} for a 3D vertical short-form animation studio.
${notes ? `User note: ${notes}` : ""}

Return ONLY valid JSON with these exact keys:
{
  "title": "Short 3-6 word name for this visual look",
  "pacing": "Cut rhythm, shot length, and motion feel (1-2 sentences)",
  "lighting": "Key/fill/rim lighting setup and shadow color feel (1-2 sentences)",
  "palette": ["#HEX1", "#HEX2", "#HEX3", "#HEX4"],
  "textures": "Exact surface texture description (grain, material finish, ink weight, paper/wood/metal feel)",
  "hookFormula": "How the opening 3 seconds grab attention or frame the subject",
  "recommendedStyle": "cartoon-3d-cel" | "graphic-novel" | "soft-warm-3d" | "luxury-keynote" | "paper-cutout",
  "recommendedLighting": "night-lamp" | "golden-hour" | "festive-twilight" | "clean-studio" | "cold-review"
}`,
    });

    const { model, json } = await callGeminiWithFallback(
      ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
      {
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      },
      25_000
    );

    const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(txt);
    return NextResponse.json({ analysis: parsed, model });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reference analysis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
