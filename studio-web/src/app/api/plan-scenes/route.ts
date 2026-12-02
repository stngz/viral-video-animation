import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";
import { SHARED_STYLE_PRESETS } from "@/lib/presets";
import type { BrandBrain, CaptionChunk, LightingMoodId, StyleLaneId, VisualReference } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      brand,
      script,
      captions = [],
      durationSec = 60,
      renderMode = "ai-frames",
      styleId = "cartoon-3d-cel",
      lightingId = "night-lamp",
      references = [],
      targetSceneCount = 12,
    } = body as {
      brand: BrandBrain;
      script: string;
      captions: CaptionChunk[];
      durationSec: number;
      renderMode?: "ai-frames" | "procedural-3d";
      styleId: StyleLaneId;
      lightingId: LightingMoodId;
      references: VisualReference[];
      targetSceneCount?: number;
    };

    if (!script?.trim()) {
      return NextResponse.json({ error: "A script is required before planning scenes." }, { status: 400 });
    }

    const totalFrames = Math.max(90, Math.round((durationSec + 2.0) * 30));
    const endCardStartF = Math.max(60, Math.round(durationSec * 30) - 36);
    const style = SHARED_STYLE_PRESETS.find((s) => s.id === styleId) || SHARED_STYLE_PRESETS[0];

    const parts: Record<string, unknown>[] = [];
    for (const ref of (references || []).slice(0, 6)) {
      const m = ref.imageUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (m) {
        parts.push({ text: `REFERENCE IMAGE [${ref.role.toUpperCase()} — "${ref.name}"]: ${ref.notes || ""}` });
        parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }

    const captionSummary =
      captions.length > 0
        ? captions
            .map((c) => `[f${c.startF}-f${c.endF} (${(c.startF / 30).toFixed(1)}s)] ${c.text}`)
            .join("\n")
        : "(No synced captions yet — divide evenly across duration.)";

    parts.push({
      text: `You are an elite short-form 9:16 animation director planning a frame-exact visual storyboard.

PROJECT: ${brand.name} — ${brand.tagline}
MARKET: ${brand.market}
BRAND CTA: ${brand.cta}
STYLE LANE: ${style.name} — ${style.promptDirective}
LIGHTING MOOD: ${lightingId}
AUDIO DURATION: ${durationSec.toFixed(2)}s (30 fps; story frames 0 to ${endCardStartF}, then end card to ${totalFrames}).

SCRIPT:
${script}

SYNCED CAPTIONS (30 fps):
${captionSummary}

Plan ${targetSceneCount} distinct, visually rich, sequential 9:16 vertical shots covering frame 0 to ${endCardStartF} with NO gaps or overlaps (each scene's endF equals the next scene's startF, last scene ends at ${totalFrames} to serve as subtle background under the end card).

CRITICAL VISUAL RULES:
1. If reference images were provided above, EVERY visualPrompt MUST faithfully preserve the exact texture/finish, character design (skin tone, hair, face, proportions), lighting atmosphere, and miniature/world feel of those references!
2. Never put random garbled text inside images (unless a clean short real-world sign/banner is explicitly essential to the beat, like a school event banner). Keep backgrounds uncluttered in the lower-third so captions stay legible.
3. Vary shot framing across scenes: wide establishing -> medium character action -> tactile close-up prop -> emotional reaction close-up -> celebratory finale.
4. Pick 1-2 dramatic turning points for a brief blackout punch headline (optional "blackoutHeadline", 2-5 words max, only on genuine turning points).

Return ONLY valid JSON:
{
  "musicMood": "warm-piano" | "afro-lounge" | "cinematic-tension" | "upbeat-story",
  "endCardHeadline": "Short compelling closing headline (5-8 words)",
  "endCardSubline": "Short supporting subline (6-12 words)",
  "endCardCta": "Clear action line (e.g. WhatsApp +260 765 657 790 or shekin.app)",
  "scenes": [
    {
      "index": 1,
      "startF": 0,
      "endF": 165,
      "title": "Short 3-5 word scene title",
      "narrationBeat": "Exact sentence(s) spoken during this scene",
      "visualPrompt": "Rich, concrete 9:16 visual description specifying subject, exact consistent character look, clothing, pose, setting, textures matching the references, lighting, camera angle, and shallow depth of field. No watermarks.",
      "cameraMove": "push-in" | "pull-out" | "pan-left" | "pan-right" | "drift-up" | "subtle-float",
      "atmosphere": "warm-dust" | "gold-sparkles" | "night-stars" | "soft-vignette" | "none",
      "transition": "cut" | "crossfade" | "blackout",
      "blackoutHeadline": "",
      "sceneTemplate": "desk-crisis" | "corridor-rush" | "spotlight-reveal" | "celebration-dance" | "night-city" | "hero-prop",
      "characterAction": "working" | "walking" | "surprised" | "celebrating" | "talking" | "waving",
      "propType": "laptop" | "phone-qr" | "trophy" | "crown" | "chart" | "none"
    }
  ]
}`,
    });

    const { model, json } = await callGeminiWithFallback(
      ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
      {
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.35,
        },
      },
      25_000
    );

    const parsed = JSON.parse(json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    const scenes = rawScenes.map((s: Record<string, unknown>, idx: number) => ({
      id: `sc_${idx + 1}_${Date.now()}`,
      index: idx + 1,
      startF: Number(s.startF ?? 0),
      endF: Number(s.endF ?? Math.round(((idx + 1) / Math.max(1, rawScenes.length)) * totalFrames)),
      title: String(s.title || `Scene ${idx + 1}`),
      narrationBeat: String(s.narrationBeat || ""),
      visualPrompt: String(s.visualPrompt || ""),
      cameraMove: String(s.cameraMove || "push-in"),
      atmosphere: String(s.atmosphere || "warm-dust"),
      transition: String(s.transition || "crossfade"),
      blackoutHeadline: s.blackoutHeadline ? String(s.blackoutHeadline) : "",
      sceneTemplate: String(s.sceneTemplate || "spotlight-reveal"),
      characterAction: String(s.characterAction || "talking"),
      propType: String(s.propType || "none"),
      status: renderMode === "procedural-3d" ? "ready" : "planned",
    }));

    // Enforce monotonic zero-gap continuity from frame 0 to totalFrames
    if (scenes.length > 0) {
      scenes[0].startF = 0;
      for (let i = 1; i < scenes.length; i++) {
        if (scenes[i].startF <= scenes[i - 1].startF + 30) {
          scenes[i].startF = scenes[i - 1].startF + Math.round(totalFrames / scenes.length);
        }
        scenes[i - 1].endF = scenes[i].startF;
      }
      scenes[scenes.length - 1].endF = totalFrames;
    }

    return NextResponse.json({
      scenes,
      musicMood: parsed.musicMood || "warm-piano",
      endCardHeadline: parsed.endCardHeadline || brand.name,
      endCardSubline: parsed.endCardSubline || brand.tagline,
      endCardCta: parsed.endCardCta || brand.cta,
      totalFrames,
      model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scene planning failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
