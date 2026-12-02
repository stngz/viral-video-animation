/**
 * Dynamic Local Laptop Render Worker ($0 Cost)
 * Watches studio-web/data/jobs/<jobId>/job.json (or runs a single job via CLI arg)
 * and renders ANY custom project, visual style, generated scene storyboard,
 * AI Studio voiceover, music mood, and synced captions via Remotion StudioJobShort!
 *
 * Usage:
 *   npm.cmd run worker
 *   node worker/render-worker.mjs C:/path/to/job.json
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { buildJobAudioMix } from "./synth-audio.mjs";

const jobsDir = path.resolve("C:/Users/user/viral-video-animation/studio-web/data/jobs");
const rendersDir = path.resolve("C:/Users/user/viral-video-animation/studio-web/data/renders");
const studioDir = path.resolve("C:/Users/user/viral-video-animation/marathon-short/studio");
const publicStudioJobDir = path.join(studioDir, "public", "studiojob");
const tmpDir = path.resolve("C:/Users/user/viral-video-animation/studio-web/tmp");

fs.mkdirSync(jobsDir, { recursive: true });
fs.mkdirSync(rendersDir, { recursive: true });
fs.mkdirSync(publicStudioJobDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

function findQueuedJobFiles() {
  const found = [];
  for (const name of fs.readdirSync(jobsDir)) {
    const full = path.join(jobsDir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      const jf = path.join(full, "job.json");
      if (fs.existsSync(jf)) found.push(jf);
    }
  }
  return found;
}

export function processJob(jobFile) {
  const job = JSON.parse(fs.readFileSync(jobFile, "utf8"));
  if (job.status !== "queued") return false;

  const jobFolder = path.dirname(jobFile);
  console.log(`\n=== Rendering ${job.id}: "${job.title}" (${job.projectName}) ===`);
  job.status = "rendering";
  job.updatedAt = new Date().toISOString();
  fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));

  try {
    const outDir = path.join(rendersDir, job.id);
    const jobPublicDir = path.join(publicStudioJobDir, job.id);
    const bundleDir = path.join(tmpDir, `bundle_${job.id}`);
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(jobPublicDir, { recursive: true });

    const isProcedural3D = job.renderMode === "procedural-3d";
    const compositionId = isProcedural3D ? "StudioJob3D" : "StudioJobShort";

    // 1. Copy all generated scene images (+ optional poster & brand crest logo) into Remotion public/studiojob/<jobId>/
    const scenesSrcDir = path.join(jobFolder, "scenes");
    let brandLogoRelPath = "";
    if (job.brandLogoFile && fs.existsSync(path.join(scenesSrcDir, job.brandLogoFile))) {
      fs.copyFileSync(path.join(scenesSrcDir, job.brandLogoFile), path.join(jobPublicDir, job.brandLogoFile));
      brandLogoRelPath = `studiojob/${job.id}/${job.brandLogoFile}`;
    }

    const remotionScenes = [];
    for (let i = 0; i < (job.scenes || []).length; i++) {
      const sc = job.scenes[i];
      const srcImg = sc.imageFile ? path.join(scenesSrcDir, sc.imageFile) : "";
      let imageRelPath = "";
      if (srcImg && fs.existsSync(srcImg)) {
        fs.copyFileSync(srcImg, path.join(jobPublicDir, sc.imageFile));
        imageRelPath = `studiojob/${job.id}/${sc.imageFile}`;
      }
      let posterRelPath = "";
      if (sc.posterFile && fs.existsSync(path.join(scenesSrcDir, sc.posterFile))) {
        fs.copyFileSync(path.join(scenesSrcDir, sc.posterFile), path.join(jobPublicDir, sc.posterFile));
        posterRelPath = `studiojob/${job.id}/${sc.posterFile}`;
      }
      remotionScenes.push({
        index: sc.index || i + 1,
        startF: sc.startF,
        endF: sc.endF,
        title: sc.title,
        imageRelPath,
        posterRelPath: posterRelPath || undefined,
        cameraMove: sc.cameraMove || "push-in",
        atmosphere: sc.atmosphere || "warm-dust",
        transition: sc.transition || "crossfade",
        blackoutHeadline: sc.blackoutHeadline || "",
        sceneTemplate: sc.sceneTemplate || "spotlight-reveal",
        characterAction: sc.characterAction || "talking",
        propType: sc.propType || "none",
      });
    }

    if (!isProcedural3D && remotionScenes.filter((s) => s.imageRelPath).length === 0) {
      throw new Error("No generated scene images found in job folder. Generate scenes in the Scenes tab or switch to Procedural 3D ($0) mode.");
    }

    // 2. Build contact sheet of scene images for AI Frames mode (Procedural 3D builds it from rendered MP4 below)
    const contactSheetPath = path.join(outDir, "contact_sheet.jpg");
    if (!isProcedural3D) {
      const sheetImgs = remotionScenes
        .filter((s) => s.imageRelPath)
        .map((s) => path.join(jobPublicDir, path.basename(s.imageRelPath)));
      const sheetList = path.join(outDir, "sheet_list.txt");
      fs.writeFileSync(
        sheetList,
        sheetImgs.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n")
      );
      const cols = Math.min(4, sheetImgs.length);
      const rows = Math.ceil(sheetImgs.length / cols);
      execSync(
        `ffmpeg -y -f concat -safe 0 -i "${sheetList}" -vf "scale=270:480,tile=${cols}x${rows}:padding=6:color=#0e1420" -frames:v 1 -q:v 3 "${contactSheetPath}"`,
        { stdio: "pipe" }
      );
    }

    // 3. Synthesize 48 kHz Stereo Score + SFX mixed under untouched voice.wav
    const voiceWavPath = path.join(jobFolder, "voice.wav");
    const mixWavPath = path.join(outDir, "mix.wav");
    const totalFrames = job.totalFrames || Math.round(((job.durationSec || 60) + 2) * 30);
    const audioStats = buildJobAudioMix({
      voiceWavPath,
      outMixPath: mixWavPath,
      tmpDir,
      totalFrames,
      mood: job.musicMood || "warm-piano",
      scenes: remotionScenes,
    });
    console.log(`Audio mix built (${audioStats.durationSec.toFixed(2)}s, peak=${audioStats.peak.toFixed(3)})`);

    // 4. Write Remotion inputProps JSON
    const endCardStartF =
      typeof job.endCardStartF === "number"
        ? job.endCardStartF
        : Math.max(60, Math.round((job.durationSec || 60) * 30) - 36);
    const propsFile = path.join(outDir, "remotion_props.json");
    const remotionProps = {
      jobId: job.id,
      projectName: job.projectName,
      brandLogoRelPath: brandLogoRelPath || undefined,
      fps: job.fps || 30,
      totalFrames,
      styleId: job.styleId || "cartoon-3d-cel",
      lightingId: job.lightingId || "night-lamp",
      captionTheme: job.captionTheme || "editorial-serif",
      brandPalette: job.brandPalette || {
        primary: "#13233A",
        accent: "#C9A55C",
        paper: "#FFF8EC",
      },
      wallTexture: job.wallTexture,
      floorTexture: job.floorTexture,
      accentTexture: job.accentTexture,
      endCardStartF,
      endCardHeadline: job.endCardHeadline || job.projectName,
      endCardSubline: job.endCardSubline || "",
      endCardDetails: job.endCardDetails || "",
      endCardCta: job.endCardCta || "",
      endCardPhones: job.endCardPhones || "",
      scenes: remotionScenes,
      captions: job.captions || [],
    };
    fs.writeFileSync(propsFile, JSON.stringify(remotionProps, null, 2));

    // 5. Bundle & Render Full HD 1080x1920 via Remotion (StudioJob3D or StudioJobShort)
    const env = { ...process.env, TEMP: tmpDir, TMP: tmpDir };
    console.log(`=== Bundling Remotion studio (${compositionId}) ===`);
    execSync(`npx.cmd remotion bundle src/index.ts --out-dir "${bundleDir}"`, {
      cwd: studioDir,
      env,
      stdio: "inherit",
    });

    const silentMp4 = path.join(outDir, "silent.mp4");
    const fullHdMp4 = path.join(outDir, `${job.id}_1080p.mp4`);
    const whatsappMp4 = path.join(outDir, `${job.id}_whatsapp.mp4`);

    console.log(`=== Rendering ${totalFrames} frames via ${compositionId} (1080x1920, 30 fps, CRF 16) ===`);
    execSync(
      `npx.cmd remotion render "${bundleDir}" ${compositionId} "${silentMp4}" --props="${propsFile}" --codec=h264 --crf=16 --scale=1.0 --concurrency=3 --gl=angle --image-format=jpeg --jpeg-quality=92`,
      { cwd: studioDir, env, stdio: "inherit" }
    );

    // 6. Mux 48 kHz master audio + encode <15 MB WhatsApp 720p copy
    execSync(
      `ffmpeg -y -i "${silentMp4}" -i "${mixWavPath}" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart "${fullHdMp4}"`,
      { stdio: "inherit" }
    );
    execSync(
      `ffmpeg -y -i "${fullHdMp4}" -vf "scale=720:1280" -c:v libx264 -pix_fmt yuv420p -crf 24 -preset medium -c:a aac -b:a 128k -movflags +faststart "${whatsappMp4}"`,
      { stdio: "inherit" }
    );
    if (isProcedural3D) {
      const stepF = Math.max(1, Math.floor(totalFrames / 8));
      const picks = Array.from({ length: 8 }, (_, k) => `eq(n\\,${Math.min(totalFrames - 5, k * stepF + 10)})`).join("+");
      execSync(
        `ffmpeg -y -i "${fullHdMp4}" -vf "select='${picks}',scale=270:480,tile=4x2:padding=6:color=#0e1420" -fps_mode vfr -frames:v 1 -q:v 3 "${contactSheetPath}"`,
        { stdio: "pipe" }
      );
    }

    // 7. Clean temporary bundle & public copy so disk stays lean
    fs.rmSync(bundleDir, { recursive: true, force: true });
    fs.rmSync(jobPublicDir, { recursive: true, force: true });

    job.status = "done";
    job.outputFullHdPath = fullHdMp4;
    job.outputWhatsappPath = whatsappMp4;
    job.contactSheetPath = contactSheetPath;
    job.updatedAt = new Date().toISOString();
    fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));

    const hdMb = (fs.statSync(fullHdMp4).size / 1024 / 1024).toFixed(2);
    const waMb = (fs.statSync(whatsappMp4).size / 1024 / 1024).toFixed(2);
    console.log(`SUCCESS! Full HD: ${fullHdMp4} (${hdMb} MB) | WhatsApp: ${whatsappMp4} (${waMb} MB)`);
    return true;
  } catch (err) {
    job.status = "failed";
    job.error = err instanceof Error ? err.message : String(err);
    job.updatedAt = new Date().toISOString();
    fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));
    console.error("Render failed:", job.error);
    return false;
  }
}

const cliArg = process.argv[2];
if (cliArg) {
  processJob(path.resolve(cliArg));
  process.exit(0);
}

console.log(`Watching ${jobsDir} for queued StudioJobShort renders... (Ctrl+C to stop)`);
setInterval(() => {
  for (const jf of findQueuedJobFiles()) {
    processJob(jf);
  }
}, 3000);
