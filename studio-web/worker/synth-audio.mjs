/**
 * Universal 48 kHz Stereo Score & SFX Synthesizer for ANY Studio Render Job.
 * Supports: "warm-piano" (cinematic emotional felt piano + warm strings),
 *           "afro-lounge" (luxury hospitality groove),
 *           "cinematic-tension" (documentary pulse),
 *           "upbeat-story", and "none".
 */
import fs from "node:fs";
import { execSync } from "node:child_process";

const SR = 48000;
const FPS = 30;

function midiHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function readVoiceMono48k(rawWavPath, tmp48Path, totalSamples) {
  execSync(`ffmpeg -y -i "${rawWavPath}" -ar 48000 -ac 2 -c:a pcm_s16le "${tmp48Path}"`, {
    stdio: "pipe",
  });
  const buf = fs.readFileSync(tmp48Path);
  const channels = buf.readUInt16LE(22);
  let pos = 12;
  let dataOffset = 44;
  let dataSize = buf.length - 44;
  while (pos < buf.length - 8) {
    const id = buf.toString("ascii", pos, pos + 4);
    const sz = buf.readUInt32LE(pos + 4);
    if (id === "data") {
      dataOffset = pos + 8;
      dataSize = sz;
      break;
    }
    pos += 8 + sz;
  }
  const n = Math.min(totalSamples, Math.floor(dataSize / (channels * 2)));
  const out = new Float32Array(totalSamples);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      sum += buf.readInt16LE(dataOffset + (i * channels + c) * 2) / 32768;
    }
    out[i] = sum / channels;
  }
  return out;
}

function writeStereoWav(outPath, left, right) {
  const n = left.length;
  const dataBytes = n * 4;
  const out = Buffer.alloc(44 + dataBytes);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write("WAVE", 8);
  out.write("fmt ", 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(dataBytes, 40);
  let off = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-0.96, Math.min(0.96, left[i]));
    const r = Math.max(-0.96, Math.min(0.96, right[i]));
    out.writeInt16LE(Math.round(l * 32767), off);
    out.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.writeFileSync(outPath, out);
}

function addWarmChime(L, R, frame, gain = 0.25) {
  const notes = [659.25, 880, 1174.66, 1318.5];
  const base = Math.round((frame / FPS) * SR);
  for (let k = 0; k < notes.length; k++) {
    const off = base + Math.round(k * 0.08 * SR);
    const len = Math.round(0.9 * SR);
    for (let i = 0; i < len && off + i < L.length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 4.2);
      const s = Math.sin(2 * Math.PI * notes[k] * t) * env * gain * 0.35;
      L[off + i] += s * (k % 2 === 0 ? 1.0 : 0.7);
      R[off + i] += s * (k % 2 === 0 ? 0.7 : 1.0);
    }
  }
}

function addSoftSwell(L, R, frame, gain = 0.28) {
  const base = Math.round((frame / FPS) * SR);
  const len = Math.round(0.9 * SR);
  for (let i = 0; i < len && base + i < L.length; i++) {
    const t = i / SR;
    const f = 54 + 42 * Math.exp(-t * 6);
    const env = Math.min(1, t / 0.015) * Math.exp(-t * 3.0);
    const s = Math.sin(2 * Math.PI * f * t) * env * gain;
    L[base + i] += s;
    R[base + i] += s;
  }
}

function synthMusic(mood, totalFrames, upliftFrame) {
  const totalSamples = Math.round((totalFrames / FPS) * SR);
  const L = new Float32Array(totalSamples);
  const R = new Float32Array(totalSamples);
  if (mood === "none") return { L, R };

  const bpm = mood === "warm-piano" ? 84 : mood === "afro-lounge" ? 112 : 104;
  const beatSec = 60 / bpm;
  const totalBeats = Math.ceil((totalFrames / FPS) / beatSec);

  // Heartfelt cinematic progression: Act 1 tender minor/sus -> Act 2 radiant major lift
  const act1 =
    mood === "warm-piano"
      ? [
          [57, 60, 64, 67], // Am7
          [53, 57, 60, 64], // Fmaj7
          [48, 55, 60, 64], // C
          [55, 59, 62, 67], // G
        ]
      : [
          [50, 57, 60, 64],
          [46, 53, 57, 62],
          [43, 50, 53, 58],
          [45, 52, 55, 60],
        ];

  const act2 =
    mood === "warm-piano"
      ? [
          [53, 60, 64, 69], // Fmaj9 (warm sunrise lift)
          [55, 62, 67, 71], // G6
          [60, 64, 67, 72], // Cmaj7
          [57, 64, 67, 71], // Am9
        ]
      : [
          [53, 60, 64, 67],
          [55, 62, 64, 67],
          [57, 60, 64, 71],
          [48, 55, 59, 64],
        ];

  for (let b = 0; b < totalBeats; b++) {
    const t0 = b * beatSec;
    const frame0 = t0 * FPS;
    const isAct2 = frame0 >= upliftFrame;
    const bar = Math.floor(b / 4);
    const beatInBar = b % 4;
    const chord = (isAct2 ? act2 : act1)[bar % 4];

    // Felt-piano gentle arpeggio note on every beat
    const noteMidi = chord[beatInBar % chord.length] + (isAct2 && beatInBar === 3 ? 12 : 0);
    const f = midiHz(noteMidi);
    const baseOff = Math.round(t0 * SR);
    const dur = Math.min(totalSamples - baseOff, Math.round(beatSec * 2.6 * SR));
    for (let i = 0; i < dur; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.014) * Math.exp(-t * (mood === "warm-piano" ? 1.35 : 2.1));
      const w =
        Math.sin(2 * Math.PI * f * t) * 0.78 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.16 * Math.exp(-t * 3.5) +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.06 * Math.exp(-t * 6.0);
      const gain = isAct2 ? 0.11 : 0.085;
      const panL = beatInBar % 2 === 0 ? 0.62 : 0.38;
      L[baseOff + i] += w * env * gain * panL;
      R[baseOff + i] += w * env * gain * (1 - panL);
    }

    // Lush warm string/pad swell on bar downbeat
    if (beatInBar === 0) {
      const padLen = Math.min(totalSamples - baseOff, Math.round(beatSec * 4.1 * SR));
      const bassF = midiHz(chord[0] - 12);
      const fifthF = midiHz(chord[1]);
      const thirdF = midiHz(chord[2]);
      for (let i = 0; i < padLen; i++) {
        const t = i / SR;
        const u = i / padLen;
        const env = Math.sin(u * Math.PI) * (isAct2 ? 0.095 : 0.062);
        const s =
          Math.sin(2 * Math.PI * bassF * t) * 0.55 +
          Math.sin(2 * Math.PI * fifthF * t) * 0.25 +
          Math.sin(2 * Math.PI * thirdF * t) * 0.2;
        L[baseOff + i] += s * env;
        R[baseOff + i] += s * env;
      }
    }
  }
  return { L, R };
}

export function buildJobAudioMix({ voiceWavPath, outMixPath, tmpDir, totalFrames, mood, scenes }) {
  const totalSamples = Math.round((totalFrames / FPS) * SR);
  const voice = fs.existsSync(voiceWavPath)
    ? readVoiceMono48k(voiceWavPath, `${tmpDir}/voice_48k.wav`, totalSamples)
    : new Float32Array(totalSamples);

  // Uplift happens around halfway (or first gold-sparkles / turning-point scene)
  const upliftScene = scenes.find(
    (s) => s.atmosphere === "gold-sparkles" || Boolean(s.blackoutHeadline)
  );
  const upliftFrame = upliftScene ? upliftScene.startF : Math.round(totalFrames * 0.5);

  const music = synthMusic(mood || "warm-piano", totalFrames, upliftFrame);
  const sfxL = new Float32Array(totalSamples);
  const sfxR = new Float32Array(totalSamples);

  for (const sc of scenes) {
    if (sc.blackoutHeadline) {
      addSoftSwell(sfxL, sfxR, sc.startF, 0.34);
    }
    if (sc.atmosphere === "gold-sparkles") {
      addWarmChime(sfxL, sfxR, sc.startF, 0.24);
    }
  }
  // Gentle chime on end card
  addWarmChime(sfxL, sfxR, Math.max(0, totalFrames - 75), 0.26);

  // Smooth auto-ducking under untouched voiceover
  const duck = new Float32Array(totalSamples);
  let envVal = 0;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(voice[i]);
    const coeff = a > envVal ? 1 / (SR * 0.018) : 1 / (SR * 0.32);
    envVal += (a - envVal) * coeff;
    const talking = Math.min(1, envVal / 0.045);
    duck[i] = 1.0 - talking * 0.55;
  }

  const outL = new Float32Array(totalSamples);
  const outR = new Float32Array(totalSamples);
  let peak = 0;
  for (let i = 0; i < totalSamples; i++) {
    const rem = totalSamples - i;
    const tailFade = rem < SR * 0.6 ? rem / (SR * 0.6) : 1.0;
    const l = voice[i] * 0.94 + music.L[i] * duck[i] * 1.15 * tailFade + sfxL[i] * 0.7;
    const r = voice[i] * 0.94 + music.R[i] * duck[i] * 1.15 * tailFade + sfxR[i] * 0.7;
    outL[i] = l;
    outR[i] = r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }

  if (peak > 0.88) {
    const scale = 0.88 / peak;
    for (let i = 0; i < totalSamples; i++) {
      outL[i] *= scale;
      outR[i] *= scale;
    }
  }

  writeStereoWav(outMixPath, outL, outR);
  return { peak: Math.min(peak, 0.88), durationSec: totalFrames / FPS };
}
