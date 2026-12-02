import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = "C:/Users/user/viral-video-animation";
const envText = fs.readFileSync(path.join(rootDir, ".env"), "utf8");
const API_KEY = envText
  .match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/m)[1]
  .replace(/^["']|["']$/g, "")
  .trim();

const jobDir = path.join(rootDir, "studio-web/data/jobs/job_bba_claymation_dance");
fs.mkdirSync(jobDir, { recursive: true });

// Tighter, more natural build-up: NO "travertine floors", NO slow phone-number reading!
const SCRIPT_V2 = `<tense> Every morning starts the same. Before the sun rises over Lusaka, Mom is out the door—working tirelessly to give him the very best.

<somber> When he gets home from school, eager to share what he built, she is already asleep on the sofa from pure exhaustion.

<quiet> Monday. Tuesday. Wednesday. He never complains. He just sets his little robot on the nightstand—and waits for his turn.

<intrigued> Then, on the drive home one evening, a poster catches her eye in the warm light: Best Buddies Academy presents Once Upon a Dance.

<revelatory> In an instant, it hits her. Work can wait. This childhood cannot.

<warm> That Saturday, laptops give way to golden crowns. Work shoes turn into dancing shoes. Because the memories that shape our children aren't made at a desk—they're made together.

<confident> Join us for an unforgettable evening. Reserve your spot on WhatsApp today.`;

function pcmToWav(pcmBuf, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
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

console.log("=== 1/2 Generating natural Kore voiceover (V2) ===");
const ttsUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(API_KEY)}`;
const ttsRes = await fetch(ttsUrl, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contents: [
      {
        parts: [
          {
            text:
              "Read in a warm, heartfelt, natural storytelling female voice with genuine emotional build-up — quiet and tender in the first half, rising into warmth and joy in the second half. Honor the cues in angle brackets without speaking them:\n\n" +
              SCRIPT_V2,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
    },
  }),
});
if (!ttsRes.ok) throw new Error(`TTS failed (${ttsRes.status}): ${(await ttsRes.text()).slice(0, 300)}`);
const ttsJson = await ttsRes.json();
const part = ttsJson?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
const mime = part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";
const sr = Number((mime.match(/rate=(\d+)/) || [, 24000])[1]);
const rawBytes = Buffer.from(part.inlineData.data, "base64");
const wavBuf = rawBytes.subarray(0, 4).toString("ascii") === "RIFF" ? rawBytes : pcmToWav(rawBytes, sr, 1, 16);

const rawPath = path.join(jobDir, "voice_v2_raw.wav");
const wav48Path = path.join(jobDir, "voice.wav");
fs.writeFileSync(rawPath, wavBuf);
execSync(`ffmpeg -y -i "${rawPath}" -ar 48000 -ac 2 -c:a pcm_s16le "${wav48Path}"`, { stdio: "pipe" });
const durationSec = Number(((wavBuf.length - 44) / (sr * 2)).toFixed(2));
console.log(`Saved voice_v2 (${durationSec}s, ${Math.round(durationSec * 30)} frames)`);

console.log("=== 2/2 Aligning natural sentence-case captions ===");
const cleanScript = SCRIPT_V2.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const alignPrompt = `Listen closely to this voiceover audio (exact duration: ${durationSec}s).
Exact spoken script:
---
${cleanScript}
---
Return ONLY valid JSON:
{
  "captions": [
    { "startSec": 0.0, "endSec": 1.8, "text": "Natural properly capitalized short caption (4-7 words max)", "accent": "Single key word" }
  ]
}
CRITICAL RULES:
- Use natural English sentence capitalization with proper nouns capitalized ("Lusaka", "Mom", "Monday", "Tuesday", "Wednesday", "Best Buddies Academy", "Once Upon a Dance", "Saturday", "WhatsApp"). NEVER ALL CAPS.
- Keep each caption short and punchy (3 to 7 words max so it fits cleanly on 1-2 lines).
- Timestamps must be monotonic and tightly synced to the actual voiceover from 0.0 to ${durationSec}s.`;

const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen"];
let parsed = null;
for (const m of models) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { inlineData: { mimeType: "audio/wav", data: wavBuf.toString("base64") } },
              { text: alignPrompt },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
      }),
    }
  );
  if (res.ok) {
    const j = await res.json();
    parsed = JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text || '{"captions":[]}');
    console.log(`Aligned with ${m}: ${(parsed.captions || []).length} captions`);
    break;
  }
}

const captions = (parsed?.captions || []).map((c) => ({
  startF: Math.max(0, Math.round((c.startSec || 0) * 30)),
  endF: Math.max(1, Math.round((c.endSec || 0.5) * 30)),
  text: String(c.text || "").trim(),
  accent: c.accent ? String(c.accent).trim() : "",
}));

fs.writeFileSync(
  path.join(jobDir, "v2_voice_meta.json"),
  JSON.stringify({ durationSec, script: SCRIPT_V2, captions }, null, 2)
);
console.log("Captions sample:");
for (const c of captions) {
  console.log(`  f${c.startF}-f${c.endF} (${(c.startF / 30).toFixed(1)}s): ${c.text} [${c.accent}]`);
}
