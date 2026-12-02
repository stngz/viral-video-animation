import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";
import { SHARED_STYLE_PRESETS } from "@/lib/presets";
import type { LightingMoodId, StyleLaneId, VisualReference } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      visualPrompt,
      styleId = "claymation-miniature",
      lightingId = "night-lamp",
      references = [],
      anchorImageUrl,
      sceneIndex = 1,
    } = body as {
      visualPrompt: string;
      styleId: StyleLaneId;
      lightingId: LightingMoodId;
      references: VisualReference[];
      anchorImageUrl?: string;
      sceneIndex?: number;
    };

    if (!visualPrompt?.trim()) {
      return NextResponse.json({ error: "visualPrompt is required." }, { status: 400 });
    }

    const style = SHARED_STYLE_PRESETS.find((s) => s.id === styleId) || SHARED_STYLE_PRESETS[0];
    const parts: Record<string, unknown>[] = [];

    // Pass ALL user-uploaded references so every scene locks tightly to texture, character & set sheets!
    for (const ref of (references || []).slice(0, 5)) {
      const m = ref.imageUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (m) {
        parts.push({
          text: `VISUAL REFERENCE (${ref.role.replace("-", " ").toUpperCase()} — "${ref.name}"): Strictly match this exact material finish, lighting, proportions, and character appearance. Do NOT reproduce any layout grid, borders, or label captions from the reference sheet — render ONE single full-bleed cinematic 9:16 frame.`,
        });
        parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }

    // Optional continuity anchor from Scene 1 so all subsequent scenes share exact character/world DNA
    if (anchorImageUrl && sceneIndex > 1) {
      const am = anchorImageUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (am) {
        parts.push({
          text: "CONTINUITY ANCHOR (Scene 1 of this exact film): Keep the exact same character faces, scale, clay/material finish, and color grade in this new shot.",
        });
        parts.push({ inlineData: { mimeType: am[1], data: am[2] } });
      }
    }

    parts.push({
      text: `Create ONE full-bleed 9:16 vertical cinematic animation frame (Scene ${sceneIndex}).

MANDATORY STYLE: ${style.promptDirective}
LIGHTING MOOD: ${lightingId}

SHOT DESCRIPTION:
${visualPrompt}

CRITICAL OUTPUT RULES:
- Full-bleed vertical 9:16 single scene ONLY (no split panels, no reference-sheet boxes, no white borders, no collage).
- Zero watermarks, zero UI chrome, zero subtitle text baked into the image.
- Keep main subjects nicely framed in the upper and middle 65% of the vertical frame so bottom captions never cover faces.`,
    });

    const { model, json } = await callGeminiWithFallback(
      ["gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-3-pro-image"],
      {
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: "9:16",
          },
        },
      }
    );

    const imgPart = json?.candidates?.[0]?.content?.parts?.find(
      (p: { inlineData?: { data?: string; mimeType?: string } }) => p.inlineData?.data
    );
    if (!imgPart) {
      return NextResponse.json(
        { error: "Image model returned no image data." },
        { status: 500 }
      );
    }

    const mime = imgPart.inlineData.mimeType || "image/png";
    const imageDataUrl = `data:${mime};base64,${imgPart.inlineData.data}`;

    return NextResponse.json({ imageDataUrl, mime, model });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Scene generation failed";
    const isQuota = /429|quota|rate-limits/i.test(raw);
    const message = isQuota
      ? "Gemini API free tier has 0 image-generation quota. Either enable billing on your AI Studio key for 1-click scene generation, or click Copy prompt + Upload frame on this scene card."
      : raw;
    return NextResponse.json({ error: message, quotaExceeded: isQuota }, { status: isQuota ? 429 : 500 });
  }
}
