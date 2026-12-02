import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import type { RenderJob, StoryboardScene } from "@/lib/types";

const JOBS_DIR = path.resolve(process.cwd(), "data", "jobs");
const memJobs = new Map<string, RenderJob>();

function isWritableLocal() {
  return !process.env.VERCEL;
}

function readAllJobs(): RenderJob[] {
  if (!isWritableLocal()) {
    return Array.from(memJobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  fs.mkdirSync(JOBS_DIR, { recursive: true });
  const entries = fs.readdirSync(JOBS_DIR);
  const out: RenderJob[] = [];
  for (const name of entries) {
    const full = path.join(JOBS_DIR, name);
    const stat = fs.statSync(full);
    if (stat.isFile() && name.endsWith(".json")) {
      try {
        out.push(JSON.parse(fs.readFileSync(full, "utf8")) as RenderJob);
      } catch {}
    } else if (stat.isDirectory()) {
      const jf = path.join(full, "job.json");
      if (fs.existsSync(jf)) {
        try {
          out.push(JSON.parse(fs.readFileSync(jf, "utf8")) as RenderJob);
        } catch {}
      }
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function GET() {
  return NextResponse.json({ jobs: readAllJobs() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const id = `job_${Date.now()}`;
    const now = new Date().toISOString();
    const { audioDataUrl, scenes = [], ...rest } = body as {
      audioDataUrl?: string;
      scenes?: StoryboardScene[];
      [k: string]: unknown;
    };

    const durationSec = Number(rest.durationSec || 60);
    const fps = 30;
    const totalFrames = Math.max(90, Math.round((durationSec + 2.0) * fps));

    const jobFolder = path.join(JOBS_DIR, id);
    const scenesDir = path.join(jobFolder, "scenes");

    const savedScenes: RenderJob["scenes"] = [];
    if (isWritableLocal()) {
      fs.mkdirSync(scenesDir, { recursive: true });
      if (typeof audioDataUrl === "string" && audioDataUrl.startsWith("data:audio/wav;base64,")) {
        fs.writeFileSync(
          path.join(jobFolder, "voice.wav"),
          Buffer.from(audioDataUrl.split(",")[1], "base64")
        );
      }
      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        let imageFile: string | undefined = sc.imageFile;
        if (sc.imageDataUrl && sc.imageDataUrl.startsWith("data:image/")) {
          const m = sc.imageDataUrl.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (m) {
            const ext = m[1] === "jpeg" ? "jpg" : m[1].replace(/[^a-z0-9]/gi, "");
            const fname = `scene_${String(i + 1).padStart(2, "0")}.${ext || "png"}`;
            fs.writeFileSync(path.join(scenesDir, fname), Buffer.from(m[2], "base64"));
            imageFile = fname;
          }
        }
        const { imageDataUrl: _drop, ...cleanSc } = sc;
        void _drop;
        savedScenes.push({ ...cleanSc, imageFile });
      }
    } else {
      for (const sc of scenes) {
        const { imageDataUrl: _drop, ...cleanSc } = sc;
        void _drop;
        savedScenes.push(cleanSc);
      }
    }

    const job: RenderJob = {
      id,
      projectId: String(rest.projectId || "shekin"),
      projectName: String(rest.projectName || "Shekin"),
      chatId: String(rest.chatId || "default"),
      title: String(rest.title || "Untitled short"),
      status: "queued",
      createdAt: now,
      updatedAt: now,
      fps,
      totalFrames,
      durationSec,
      renderMode: (rest.renderMode as RenderJob["renderMode"]) || "ai-frames",
      styleId: (rest.styleId as RenderJob["styleId"]) || "claymation-miniature",
      lightingId: (rest.lightingId as RenderJob["lightingId"]) || "night-lamp",
      captionTheme: (rest.captionTheme as RenderJob["captionTheme"]) || "editorial-serif",
      musicMood: (rest.musicMood as RenderJob["musicMood"]) || "warm-piano",
      brandPalette: (rest.brandPalette as RenderJob["brandPalette"]) || {
        primary: "#13233A",
        accent: "#C9A55C",
        paper: "#FAF7F0",
      },
      endCardHeadline: String(rest.endCardHeadline || rest.projectName || ""),
      endCardSubline: String(rest.endCardSubline || ""),
      endCardCta: String(rest.endCardCta || ""),
      voice: (rest.voice as RenderJob["voice"]) || "Orus",
      script: String(rest.script || ""),
      captions: (rest.captions as RenderJob["captions"]) || [],
      scenes: savedScenes,
      wallTexture: rest.wallTexture as RenderJob["wallTexture"],
      floorTexture: rest.floorTexture as RenderJob["floorTexture"],
      accentTexture: rest.accentTexture as RenderJob["accentTexture"],
    };

    if (isWritableLocal()) {
      fs.writeFileSync(path.join(jobFolder, "job.json"), JSON.stringify(job, null, 2));
    } else {
      memJobs.set(id, job);
    }

    return NextResponse.json({
      job,
      mode: isWritableLocal() ? "local-disk" : "cloud-downloadable",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to queue render job";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
