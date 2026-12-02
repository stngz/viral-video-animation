import fs from "node:fs";
import path from "node:path";

/**
 * Resolves GEMINI_API_KEY from Vercel/Next env vars first, then falls back to
 * parent workspace ../.env when running locally on the laptop. Never logs the key.
 */
export function getGeminiApiKey(): string {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  // Local dev convenience fallback to workspace root .env
  try {
    const parentEnv = path.resolve(process.cwd(), "..", ".env");
    if (fs.existsSync(parentEnv)) {
      const text = fs.readFileSync(parentEnv, "utf8");
      const m = text.match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/m);
      if (m?.[1]) return m[1].replace(/^["']|["']$/g, "").trim();
    }
  } catch {
    // Ignore on serverless
  }
  throw new Error("GEMINI_API_KEY is not configured in environment variables.");
}

export async function callGeminiWithFallback(
  models: string[],
  payload: Record<string, unknown>
) {
  const apiKey = getGeminiApiKey();
  let lastError = "";
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = await res.json();
      return { model, json };
    }
    const errText = await res.text();
    lastError = `${model} (${res.status}): ${errText.slice(0, 260)}`;
    // Retry on 503/429/404 model unavailability
    if (![404, 429, 500, 503].includes(res.status)) {
      throw new Error(lastError);
    }
  }
  throw new Error(`Gemini request failed across fallback models: ${lastError}`);
}

export function pcmToWavBuffer(
  pcmBuf: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}
