import { NextRequest, NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";
import { SHARED_STYLE_PRESETS } from "@/lib/presets";
import type { LightingMoodId, StyleLaneId, VisualReference } from "@/lib/types";

export const maxDuration = 60;

interface GatewayImageResult {
  imageDataUrl: string;
  mime: string;
  model: string;
  provider: "vercel-ai-gateway";
}

async function generateViaVercelAiGateway(
  token: string,
  references: VisualReference[],
  anchorImageUrl: string | undefined,
  sceneIndex: number,
  promptText: string
): Promise<GatewayImageResult> {
  const content: Array<Record<string, unknown>> = [];

  for (const ref of (references || []).slice(0, 4)) {
    if (ref.imageUrl?.startsWith("data:image/")) {
      content.push({
        type: "text",
        text: `VISUAL REFERENCE (${ref.role.replace("-", " ").toUpperCase()} — "${ref.name}"): Strictly match this exact material finish, lighting, proportions, and character appearance. Do NOT reproduce any layout grid, borders, or label captions — render ONE single full-bleed cinematic 9:16 vertical frame.`,
      });
      content.push({
        type: "image_url",
        image_url: { url: ref.imageUrl },
      });
    }
  }

  if (anchorImageUrl && sceneIndex > 1 && anchorImageUrl.startsWith("data:image/")) {
    content.push({
      type: "text",
      text: "CONTINUITY ANCHOR (Scene 1 of this exact film): Keep the exact same character faces, scale, clay/material finish, and color grade in this new shot.",
    });
    content.push({
      type: "image_url",
      image_url: { url: anchorImageUrl },
    });
  }

  content.push({ type: "text", text: promptText });

  const gatewayModels = [
    "google/gemini-3.1-flash-image",
    "google/gemini-2.5-flash-image",
    "google/gemini-3.1-flash-lite-image",
  ];

  let lastErr = "";
  for (const model of gatewayModels) {
    try {
      const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content }],
          modalities: ["text", "image"],
          stream: false,
        }),
        signal: AbortSignal.timeout(38_000),
      });

      if (!res.ok) {
        const errText = await res.text();
        lastErr = `${model} (${res.status}): ${errText.slice(0, 260)}`;
        if (res.status === 402 || res.status === 403 || res.status === 401) {
          throw new Error(lastErr);
        }
        continue;
      }

      const json = await res.json();
      const msg = json?.choices?.[0]?.message;
      const firstImg =
        msg?.images?.[0]?.image_url?.url ||
        (Array.isArray(msg?.content)
          ? msg.content.find((p: { type?: string; image_url?: { url?: string } }) => p?.image_url?.url)?.image_url?.url
          : undefined);

      if (typeof firstImg === "string" && firstImg.startsWith("data:image/")) {
        const mimeMatch = firstImg.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        return {
          imageDataUrl: firstImg,
          mime: mimeMatch?.[1] || "image/png",
          model,
          provider: "vercel-ai-gateway",
        };
      }
      lastErr = `${model}: returned no image data`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/401|402|403|customer_verification_required|insufficient_funds/i.test(msg)) {
        throw err;
      }
      lastErr = `${model}: ${msg}`;
    }
  }

  throw new Error(`Vercel AI Gateway image generation failed: ${lastErr}`);
}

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

    const promptText = `Create ONE full-bleed 9:16 vertical cinematic animation frame (Scene ${sceneIndex}, portrait 9:16 aspect ratio).

MANDATORY STYLE: ${style.promptDirective}
LIGHTING MOOD: ${lightingId}

SHOT DESCRIPTION:
${visualPrompt}

CRITICAL OUTPUT RULES:
- Full-bleed vertical 9:16 single scene ONLY (no split panels, no reference-sheet boxes, no white borders, no collage).
- Zero watermarks, zero UI chrome, zero subtitle text baked into the image.
- Keep main subjects nicely framed in the upper and middle 65% of the vertical frame so bottom captions never cover faces.`;

    // 1. Try Vercel AI Gateway first when OIDC or AI_GATEWAY_API_KEY is available (uses built-in Vercel credits!)
    const gatewayToken =
      process.env.AI_GATEWAY_API_KEY?.trim() ||
      req.headers.get("x-vercel-oidc-token")?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim() ||
      "";

    let gatewayError = "";
    if (gatewayToken) {
      try {
        const gw = await generateViaVercelAiGateway(
          gatewayToken,
          references,
          anchorImageUrl,
          sceneIndex,
          promptText
        );
        return NextResponse.json(gw);
      } catch (err) {
        gatewayError = err instanceof Error ? err.message : String(err);
      }
    }

    // 2. Fallback to direct Gemini API key (works if billing is enabled on AI Studio)
    const parts: Record<string, unknown>[] = [];
    for (const ref of (references || []).slice(0, 5)) {
      const m = ref.imageUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (m) {
        parts.push({
          text: `VISUAL REFERENCE (${ref.role.replace("-", " ").toUpperCase()} — "${ref.name}"): Strictly match this exact material finish, lighting, proportions, and character appearance. Do NOT reproduce any layout grid, borders, or label captions from the reference sheet — render ONE single full-bleed cinematic 9:16 frame.`,
        });
        parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }

    if (anchorImageUrl && sceneIndex > 1) {
      const am = anchorImageUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (am) {
        parts.push({
          text: "CONTINUITY ANCHOR (Scene 1 of this exact film): Keep the exact same character faces, scale, clay/material finish, and color grade in this new shot.",
        });
        parts.push({ inlineData: { mimeType: am[1], data: am[2] } });
      }
    }

    parts.push({ text: promptText });

    try {
      const { model, json } = await callGeminiWithFallback(
        ["gemini-3.1-flash-image", "gemini-2.5-flash-image", "gemini-3.1-flash-lite-image"],
        {
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: {
              aspectRatio: "9:16",
            },
          },
        },
        30_000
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

      return NextResponse.json({ imageDataUrl, mime, model, provider: "gemini-direct" });
    } catch (geminiErr) {
      const raw = geminiErr instanceof Error ? geminiErr.message : "Scene generation failed";
      const needsVercelCard = /customer_verification_required/i.test(gatewayError);
      const isQuota = /429|quota|rate-limits|insufficient_funds/i.test(raw + " " + gatewayError);

      let message = raw;
      if (needsVercelCard) {
        message =
          "Vercel AI Gateway needs a verification card on your Vercel Billing page to unlock your $5/mo free credits (or switch Render Mode to 'Procedural 3D ($0)' for unlimited free 3D scenes, or use Copy prompt + Upload frame from Google Flow).";
      } else if (isQuota) {
        message =
          "Free Gemini API key has 0 image quota. Switch Render Mode to 'Procedural 3D ($0)' for unlimited free 3D animation, use Copy prompt + Upload frame from Google Flow, or verify Vercel AI Gateway credits.";
      } else if (gatewayError) {
        message = `${gatewayError.slice(0, 180)} | Direct Gemini: ${raw.slice(0, 120)}`;
      }
      return NextResponse.json({ error: message, quotaExceeded: isQuota || needsVercelCard }, { status: 429 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scene generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
