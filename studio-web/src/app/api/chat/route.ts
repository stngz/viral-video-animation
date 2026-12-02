import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";
import type { BrandBrain, ChatMessage } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      brand,
      messages,
      activeStyleName,
      activeWallName,
      activeFloorName,
      activeLightingName,
      currentScript,
    } = body as {
      brand: BrandBrain;
      messages: ChatMessage[];
      activeStyleName: string;
      activeWallName: string;
      activeFloorName: string;
      activeLightingName: string;
      currentScript?: string;
    };

    const systemPrompt = `You are the Creative Director Brain for "${brand.name}" inside a hosted short-form 3D video studio.

BRAND BRAIN (${brand.name}):
- What it is: ${brand.tagline}
- Target market: ${brand.market}
- Palette: Primary ${brand.palette.primary}, Accent ${brand.palette.accent}, Paper ${brand.palette.paper}
- CTA: ${brand.cta}
- Mandatory rules:
${brand.rules.map((r) => `  - ${r}`).join("\n")}
- Strictly forbidden:
${brand.forbidden.map((f) => `  - ${f}`).join("\n")}

ACTIVE VISUAL STAGE SETTINGS:
- Visual style: ${activeStyleName}
- Wall texture: ${activeWallName}
- Floor texture: ${activeFloorName}
- Lighting mood: ${activeLightingName}
${currentScript ? `\nCURRENT SCRIPT DRAFT:\n${currentScript.slice(0, 1400)}` : ""}

HOW TO RESPOND:
- Be concise, sharp, and practical — like an elite creative director collaborating in a clean studio. Zero corporate fluff.
- When pitching content ideas, give crisp, specific hooks and visual beats that fit the active style and textures.
- Whenever you write or revise a full voiceover script ready for Google AI Studio TTS, wrap the clean paste-ready script inside <voiceover_script>...</voiceover_script> tags:
  * Target 115-160 words (~45-65 seconds).
  * Include natural <emotion> tags like <tense>, <confident>, <warm>, <revelatory>.
  * Spell out numbers in words (e.g. "ten at night", "ninety-five percent", "shekin dot app") so AI Studio TTS reads them cleanly.`;

    const contents = (messages || []).slice(-16).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const { model, json } = await callGeminiWithFallback(
      ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.7 },
      },
      18_000
    );

    const rawText: string =
      json?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("")
        .trim() || "No response returned.";

    const scriptMatch = rawText.match(/<voiceover_script>([\s\S]*?)<\/voiceover_script>/i);
    const extractedScript = scriptMatch ? scriptMatch[1].trim() : undefined;
    const cleanReply = rawText
      .replace(/<voiceover_script>[\s\S]*?<\/voiceover_script>/gi, (m) =>
        m
          .replace(/<\/?voiceover_script>/gi, "")
          .trim()
      )
      .trim();

    return NextResponse.json({
      reply: cleanReply,
      extractedScript,
      model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Director chat error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
