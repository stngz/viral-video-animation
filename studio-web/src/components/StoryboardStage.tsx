"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type {
  BrandBrain,
  CaptionChunk,
  CaptionThemeId,
  StoryboardScene,
} from "@/lib/types";

interface StoryboardStageProps {
  brand: BrandBrain;
  scenes: StoryboardScene[];
  captions: CaptionChunk[];
  captionTheme: CaptionThemeId;
  audioDataUrl?: string;
  durationSec: number;
  endCardHeadline: string;
  endCardSubline: string;
  endCardCta: string;
  selectedSceneIndex?: number;
}

export const StoryboardStage: React.FC<StoryboardStageProps> = ({
  brand,
  scenes,
  captions,
  captionTheme,
  audioDataUrl,
  durationSec,
  endCardHeadline,
  endCardSubline,
  endCardCta,
  selectedSceneIndex,
}) => {
  const totalSec = Math.max(5, durationSec + 2);
  const [currentSec, setCurrentSec] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);

  // Jump scrubber when user clicks a specific scene card
  useEffect(() => {
    if (typeof selectedSceneIndex === "number" && scenes[selectedSceneIndex]) {
      const target = scenes[selectedSceneIndex].startF / 30 + 0.15;
      setCurrentSec(target);
      if (audioRef.current) audioRef.current.currentTime = Math.min(target, durationSec);
    }
  }, [selectedSceneIndex, scenes, durationSec]);

  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      audioRef.current?.pause();
      return;
    }

    if (audioRef.current && audioDataUrl) {
      audioRef.current.currentTime = Math.min(currentSec, durationSec);
      audioRef.current.play().catch(() => {});
    }
    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setCurrentSec((prev) => {
        const next =
          audioRef.current && !audioRef.current.paused && prev < durationSec
            ? audioRef.current.currentTime
            : prev + dt;
        if (next >= totalSec) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, audioDataUrl, totalSec, durationSec]);

  const frame = Math.round(currentSec * 30);
  const endCardStartF = Math.max(60, Math.round(durationSec * 30) - 36);
  const inEndCard = frame >= endCardStartF;

  const activeScene = useMemo(() => {
    if (!scenes.length) return null;
    return scenes.find((s) => frame >= s.startF && frame < s.endF) || scenes[scenes.length - 1];
  }, [scenes, frame]);

  const activeCaption = useMemo(() => {
    return captions.find((c) => frame >= c.startF && frame <= c.endF) || null;
  }, [captions, frame]);

  const localF = activeScene ? frame - activeScene.startF : 0;
  const durF = activeScene ? Math.max(1, activeScene.endF - activeScene.startF) : 1;
  const progress = Math.max(0, Math.min(1, localF / durF));
  const showBlackout =
    Boolean(activeScene?.blackoutHeadline?.trim()) && localF >= 0 && localF < 22 && !inEndCard;

  const scale =
    activeScene?.cameraMove === "pull-out"
      ? 1.12 - progress * 0.09
      : 1.02 + progress * 0.1;
  const tx =
    activeScene?.cameraMove === "pan-left"
      ? 10 - progress * 20
      : activeScene?.cameraMove === "pan-right"
        ? -10 + progress * 20
        : 0;

  return (
    <div className="flex flex-col gap-2.5">
      {audioDataUrl && <audio ref={audioRef} src={audioDataUrl} preload="auto" />}

      <div className="relative mx-auto aspect-[9/16] w-full max-w-[272px] overflow-hidden rounded-[14px] border border-[var(--border-strong)] bg-[#0e1522]">
        {activeScene?.imageDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeScene.imageDataUrl}
            alt={activeScene.title}
            className="h-full w-full object-cover transition-opacity duration-200"
            style={{
              transform: `scale(${scale.toFixed(3)}) translate3d(${tx.toFixed(1)}px, 0, 0)`,
            }}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="text-[13px] font-medium text-[var(--ink)]">
              {scenes.length > 0 ? "Ready to generate frames" : "No scenes planned yet"}
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted)]">
              {scenes.length > 0
                ? 'Open the Scenes tab and click "Generate all frames" to render your storyboard in your uploaded reference style.'
                : 'Open the Scenes tab and click "Plan scenes" to break your script into beat-matched shots.'}
            </p>
          </div>
        )}

        {/* Scrim */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(10,14,22,0.3) 0%, rgba(10,14,22,0) 24%, rgba(10,14,22,0) 62%, rgba(10,14,22,0.72) 100%)",
          }}
        />

        {/* Brand mark top-left */}
        {!showBlackout && !inEndCard && activeScene?.imageDataUrl && (
          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: brand.palette.accent }}
            />
            <span className="font-serif text-[12px] font-semibold text-white drop-shadow">
              {brand.name}
            </span>
          </div>
        )}

        {/* Blackout turning point */}
        {showBlackout && activeScene?.blackoutHeadline && (
          <div
            className="absolute inset-0 flex items-center justify-center px-6 text-center"
            style={{ backgroundColor: brand.palette.primary }}
          >
            <span
              className="font-serif text-[22px] font-bold leading-tight"
              style={{ color: brand.palette.paper }}
            >
              {activeScene.blackoutHeadline}
            </span>
          </div>
        )}

        {/* Live synced caption */}
        {activeCaption && captionTheme !== "clean-capcut" && !showBlackout && !inEndCard && (
          <div className="pointer-events-none absolute right-3 bottom-10 left-3 flex justify-center">
            <div
              className={`px-3 py-1.5 text-center leading-snug ${
                captionTheme === "editorial-serif"
                  ? "rounded-[10px] border border-[#C9A55C]/60 bg-[#121A28]/88 font-serif text-[12px] font-semibold text-[#FFF8EC]"
                  : captionTheme === "bold-tiktok"
                    ? "rounded-[6px] bg-black/85 text-[12px] font-black text-white uppercase"
                    : "rounded-[10px] border border-[#C9A55C]/60 bg-[#0D192B]/88 text-[11px] font-extrabold text-[#FAF7F0] uppercase"
              }`}
            >
              {captionTheme === "editorial-serif"
                ? activeCaption.text.charAt(0) + activeCaption.text.slice(1).toLowerCase()
                : activeCaption.text}
            </div>
          </div>
        )}

        {/* End card preview */}
        {inEndCard && scenes.some((s) => s.imageDataUrl) && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center"
            style={{ backgroundColor: `${brand.palette.primary}e6` }}
          >
            <div
              className="mb-2 h-0.5 w-8"
              style={{ backgroundColor: brand.palette.accent }}
            />
            <div
              className="text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: brand.palette.accent }}
            >
              {brand.name}
            </div>
            <div
              className="mt-1.5 font-serif text-[17px] font-bold leading-tight"
              style={{ color: brand.palette.paper }}
            >
              {endCardHeadline || brand.name}
            </div>
            {endCardSubline && (
              <div className="mt-1.5 text-[11px] text-white/75">{endCardSubline}</div>
            )}
            {endCardCta && (
              <div
                className="mt-3 rounded-full px-3.5 py-1 text-[10px] font-bold"
                style={{
                  backgroundColor: brand.palette.accent,
                  color: brand.palette.primary,
                }}
              >
                {endCardCta}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Play / Scrub controls */}
      <div className="mx-auto flex w-full max-w-[272px] items-center gap-2.5">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="studio-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--surface-hover)]"
          aria-label={playing ? "Pause preview" : "Play preview"}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={totalSec}
          step={0.1}
          value={currentSec}
          onChange={(e) => {
            const v = Number(e.target.value);
            setCurrentSec(v);
            if (audioRef.current) audioRef.current.currentTime = Math.min(v, durationSec);
          }}
          className="h-1 flex-1 accent-white"
        />
        <span className="tabular-nums text-[11px] text-[var(--muted)]">
          {currentSec.toFixed(1)}s
        </span>
      </div>
    </div>
  );
};
