"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { LIGHTING_MOODS, SHARED_STYLE_PRESETS } from "@/lib/presets";
import type {
  BrandBrain,
  CaptionChunk,
  CaptionThemeId,
  LightingMoodId,
  StoryboardScene,
  StyleLaneId,
  TextureSwatch,
} from "@/lib/types";

interface LiveStage3DProps {
  brand: BrandBrain;
  styleId: StyleLaneId;
  lightingId: LightingMoodId;
  captionTheme: CaptionThemeId;
  wallTexture: TextureSwatch;
  floorTexture: TextureSwatch;
  accentTexture: TextureSwatch;
  sampleCaption?: CaptionChunk;
  activeScene?: StoryboardScene;
}

type StageCameraView = "room" | "desk" | "hq";

function buildProceduralTexture(swatch: TextureSwatch): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = swatch.color;
  ctx.fillRect(0, 0, 512, 512);

  const sec = swatch.secondaryColor || "rgba(255,255,255,0.16)";

  switch (swatch.pattern) {
    case "navy-panel":
      ctx.strokeStyle = sec;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 6;
      for (let x = 28; x < 512; x += 124) {
        ctx.strokeRect(x, 28, 96, 456);
      }
      ctx.globalAlpha = 1;
      break;
    case "wood-plank":
      for (let r = 0; r < 8; r++) {
        ctx.fillStyle = r % 2 === 0 ? "rgba(255,235,200,0.06)" : "rgba(0,0,0,0.1)";
        ctx.fillRect(0, r * 64, 512, 64);
        ctx.fillStyle = sec;
        ctx.fillRect(0, r * 64, 512, 3);
      }
      break;
    case "travertine":
      ctx.strokeStyle = sec;
      ctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 128) {
        for (let x = 0; x < 512; x += 128) {
          ctx.fillStyle = (x / 128 + y / 128) % 2 === 0 ? swatch.color : sec;
          ctx.globalAlpha = 0.25;
          ctx.fillRect(x + 2, y + 2, 124, 124);
          ctx.globalAlpha = 0.45;
          ctx.strokeRect(x, y, 128, 128);
        }
      }
      ctx.globalAlpha = 1;
      break;
    case "halftone":
      ctx.fillStyle = sec;
      for (let y = 12; y < 512; y += 22) {
        for (let x = 12; x < 512; x += 22) {
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case "paper-grain":
    case "stucco":
    case "concrete":
      for (let i = 0; i < 900; i++) {
        const x = (i * 197) % 512;
        const y = (i * 313) % 512;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
        ctx.fillRect(x, y, 16, 6);
      }
      break;
    case "gold-brush":
      for (let y = 0; y < 512; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? "rgba(255,245,215,0.12)" : "rgba(0,0,0,0.07)";
        ctx.fillRect(0, y, 512, 2);
      }
      break;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function buildBrandCardTexture(brand: BrandBrain): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 400;
  c.height = 560;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = brand.palette.primary;
  ctx.fillRect(0, 0, 400, 560);
  ctx.strokeStyle = brand.palette.accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 364, 524);

  ctx.fillStyle = brand.palette.paper;
  ctx.font = "700 38px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(brand.name.toLowerCase(), 200, 96);

  // Clean QR block preview
  ctx.fillStyle = brand.palette.paper;
  ctx.beginPath();
  ctx.roundRect(96, 146, 208, 208, 16);
  ctx.fill();
  ctx.fillStyle = brand.palette.primary;
  const cell = 16;
  for (let y = 0; y < 11; y++) {
    for (let x = 0; x < 11; x++) {
      if ((x * 7 + y * 13 + x * y) % 5 < 3) {
        ctx.fillRect(112 + x * cell, 162 + y * cell, cell - 2, cell - 2);
      }
    }
  }

  ctx.fillStyle = brand.palette.accent;
  ctx.font = "700 22px sans-serif";
  ctx.fillText("LIVE 3D PREVIEW", 200, 424);
  ctx.fillStyle = brand.palette.paper;
  ctx.font = "500 17px sans-serif";
  ctx.fillText("Swap textures & lighting live", 200, 464);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const LiveStage3D: React.FC<LiveStage3DProps> = ({
  brand,
  styleId,
  lightingId,
  captionTheme,
  wallTexture,
  floorTexture,
  accentTexture,
  sampleCaption,
  activeScene,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<StageCameraView>("room");

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    wallMat: THREE.MeshStandardMaterial;
    floorMat: THREE.MeshStandardMaterial;
    accentMat: THREE.MeshStandardMaterial;
    cardMat: THREE.MeshBasicMaterial;
    inkGroup: THREE.Group;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    ambientLight: THREE.HemisphereLight;
    heroGroup: THREE.Group;
    targetCam: { pos: THREE.Vector3; look: THREE.Vector3 };
  } | null>(null);

  // Initialize Three.js WebGL stage once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const w = el.clientWidth || 320;
    const h = el.clientHeight || 568;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0B1628");

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);
    camera.position.set(1.35, 1.55, 2.75);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    el.innerHTML = "";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    el.appendChild(renderer.domElement);

    const ambientLight = new THREE.HemisphereLight("#ffffff", "#1e293b", 0.9);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight("#ffd39b", 2.0);
    keyLight.position.set(3.2, 4.5, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#c9a55c", 1.4);
    rimLight.position.set(-3.0, 2.8, -2.5);
    scene.add(rimLight);

    const wallMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.65, metalness: 0.05 });
    const floorMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.08 });
    const accentMat = new THREE.MeshStandardMaterial({ color: "#c9a55c", roughness: 0.35, metalness: 0.55 });
    const cardMat = new THREE.MeshBasicMaterial({ map: buildBrandCardTexture(brand) });

    // Room floor & walls
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8, 4.5, 0.2), wallMat);
    backWall.position.set(0, 2.25, -1.6);
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.5, 8), wallMat);
    leftWall.position.set(-2.6, 2.25, 0);
    scene.add(leftWall);

    // Architectural gold arch trim on back wall
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 12, 32, Math.PI), accentMat);
    arch.position.set(0, 1.85, -1.45);
    scene.add(arch);

    // Stylized hero furniture + character + card group
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    const inkGroup = new THREE.Group();
    scene.add(inkGroup);

    const addBoxWithInk = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      parent: THREE.Object3D = heroGroup,
      rot?: [number, number, number]
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      if (rot) mesh.rotation.set(...rot);
      parent.add(mesh);

      const edges = new THREE.EdgesGeometry(geo, 28);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: "#0b0a0e", transparent: true, opacity: 0.85 })
      );
      line.position.copy(mesh.position);
      line.rotation.copy(mesh.rotation);
      inkGroup.add(line);
      return mesh;
    };

    // Nightstand / Counter pedestal
    addBoxWithInk(new THREE.BoxGeometry(1.45, 0.78, 0.88), floorMat, [0.35, 0.39, -0.45]);
    addBoxWithInk(new THREE.BoxGeometry(1.52, 0.06, 0.94), accentMat, [0.35, 0.81, -0.45]);

    // Warm Bedside Lamp
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.28, 16), accentMat);
    lampBase.position.set(0.84, 0.98, -0.58);
    heroGroup.add(lampBase);
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.24, 0.28, 18),
      new THREE.MeshStandardMaterial({
        color: "#fff4d9",
        emissive: "#ffba66",
        emissiveIntensity: 0.9,
        roughness: 0.4,
      })
    );
    lampShade.position.set(0.84, 1.24, -0.58);
    heroGroup.add(lampShade);

    // Brand QR Table Tent Card
    const cardBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.64, 0.04),
      new THREE.MeshStandardMaterial({ color: "#13233a", roughness: 0.4 })
    );
    cardBack.position.set(0.16, 1.16, -0.35);
    cardBack.rotation.set(-0.14, -0.22, 0);
    heroGroup.add(cardBack);
    const cardFace = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.6), cardMat);
    cardFace.position.set(0.16, 1.16, -0.326);
    cardFace.rotation.set(-0.14, -0.22, 0);
    heroGroup.add(cardFace);

    // Stylized 3D Character Silhouette (left of pedestal)
    const skinMat = new THREE.MeshStandardMaterial({ color: "#8d5b3e", roughness: 0.55 });
    const blazerMat = new THREE.MeshStandardMaterial({ color: "#1a2f4d", roughness: 0.6 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.48, 8, 16), blazerMat);
    torso.position.set(-0.85, 1.08, -0.15);
    heroGroup.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 18), skinMat);
    head.position.set(-0.85, 1.72, -0.15);
    heroGroup.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: "#16171d", roughness: 0.8 })
    );
    hair.position.set(-0.85, 1.75, -0.17);
    heroGroup.add(hair);

    // Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#111114" });
    for (const ex of [-0.93, -0.77]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), eyeMat);
      eye.position.set(ex, 1.72, 0.075);
      heroGroup.add(eye);
    }

    const targetCam = {
      pos: new THREE.Vector3(0.42, 1.52, 2.55),
      look: new THREE.Vector3(-0.08, 1.24, -0.45),
    };

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      wallMat,
      floorMat,
      accentMat,
      cardMat,
      inkGroup,
      keyLight,
      rimLight,
      ambientLight,
      heroGroup,
      targetCam,
    };

    let rafId = 0;
    const t0 = performance.now();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = (performance.now() - t0) / 1000;
      camera.position.lerp(targetCam.pos, 0.07);
      camera.position.x += Math.sin(t * 0.55) * 0.0008;
      camera.lookAt(targetCam.look);
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const nw = el.clientWidth || 320;
      const nh = el.clientHeight || 568;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live reactive updates when textures, style, lighting, brand, or camera change
  useEffect(() => {
    const r = sceneRefs.current;
    if (!r) return;

    const style = SHARED_STYLE_PRESETS.find((s) => s.id === styleId) || SHARED_STYLE_PRESETS[0];
    const light = LIGHTING_MOODS.find((l) => l.id === lightingId) || LIGHTING_MOODS[0];

    r.scene.background = new THREE.Color(light.bgHex);
    r.keyLight.color.set(light.keyHex);
    r.rimLight.color.set(light.rimHex);

    r.wallMat.roughness = style.roughness;
    r.floorMat.roughness = Math.max(0.25, style.roughness - 0.1);

    // Update ink edge visibility based on chosen visual lane
    r.inkGroup.traverse((obj) => {
      if (obj instanceof THREE.LineSegments) {
        const m = obj.material as THREE.LineBasicMaterial;
        m.opacity = style.inkStrength;
      }
    });

    const applySwatch = (mat: THREE.MeshStandardMaterial, swatch: TextureSwatch) => {
      if (swatch.kind === "uploaded" && swatch.imageUrl) {
        const loader = new THREE.TextureLoader();
        loader.load(swatch.imageUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(2, 2);
          mat.map = tex;
          mat.color.set("#ffffff");
          mat.needsUpdate = true;
        });
      } else {
        const old = mat.map;
        mat.map = buildProceduralTexture(swatch);
        mat.color.set("#ffffff");
        mat.needsUpdate = true;
        old?.dispose();
      }
    };

    applySwatch(r.wallMat, wallTexture);
    applySwatch(r.floorMat, floorTexture);
    applySwatch(r.accentMat, accentTexture);

    const oldCard = r.cardMat.map;
    r.cardMat.map = buildBrandCardTexture(brand);
    r.cardMat.needsUpdate = true;
    oldCard?.dispose();
  }, [brand, styleId, lightingId, wallTexture, floorTexture, accentTexture]);

  // Camera view selector (also reacts to activeScene template in Procedural 3D mode!)
  useEffect(() => {
    const r = sceneRefs.current;
    if (!r) return;
    if (activeScene?.sceneTemplate === "desk-crisis" || activeScene?.sceneTemplate === "hero-prop") {
      r.targetCam.pos.set(0.65, 1.32, 1.32);
      r.targetCam.look.set(0.18, 1.12, -0.35);
      return;
    }
    if (activeScene?.sceneTemplate === "corridor-rush" || activeScene?.sceneTemplate === "night-city") {
      r.targetCam.pos.set(-1.35, 1.65, 2.35);
      r.targetCam.look.set(-0.2, 1.35, -0.5);
      return;
    }
    if (view === "room") {
      r.targetCam.pos.set(0.35, 1.48, 2.55);
      r.targetCam.look.set(-0.08, 1.24, -0.45);
    } else if (view === "desk") {
      r.targetCam.pos.set(0.65, 1.32, 1.32);
      r.targetCam.look.set(0.18, 1.12, -0.35);
    } else {
      r.targetCam.pos.set(-1.35, 1.65, 2.35);
      r.targetCam.look.set(-0.2, 1.35, -0.5);
    }
  }, [view, activeScene?.sceneTemplate, activeScene?.index]);

  const captionText =
    activeScene?.narrationBeat || sampleCaption?.text || "ONE QR CARD. EVERY SHIFT SYNCED.";
  const captionAccent = activeScene?.narrationBeat ? "" : sampleCaption?.accent || "QR CARD";

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-[var(--ink)]">Live 9:16 stage</span>
        <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[12px]">
          {(
            [
              ["room", "Wide"],
              ["desk", "QR close"],
              ["hq", "Angle"],
            ] as [StageCameraView, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`studio-btn rounded-[6px] px-2 py-1 ${
                view === id
                  ? "bg-[var(--surface-hover)] text-[var(--ink)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Crisp 9:16 vertical viewport */}
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[272px] overflow-hidden rounded-[14px] border border-[var(--border-strong)] bg-[#0b1423]">
        <div ref={containerRef} className="h-full w-full" />

        {/* Subtle brand watermark top-left */}
        <div className="pointer-events-none absolute top-3 left-3 text-[12px] font-medium tracking-wide text-white/90 drop-shadow">
          {brand.name.toLowerCase()}
        </div>

        {/* Active 3D scene choreography badge */}
        {activeScene && (
          <div className="pointer-events-none absolute top-3 right-3 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur-sm">
            Shot {activeScene.index} · {(activeScene.sceneTemplate || "3d").replace("-", " ")}
          </div>
        )}

        {/* Live caption theme preview */}
        {captionTheme !== "clean-capcut" && (
          <div className="pointer-events-none absolute right-3 bottom-9 left-3 flex justify-center">
            <div
              className={`px-3 py-1.5 text-center leading-tight ${
                captionTheme === "baked-minimal"
                  ? "rounded-[10px] border border-[#C9A55C]/60 bg-[#0D192B]/90 text-[12px] font-extrabold tracking-wide text-[#FAF7F0] uppercase"
                  : captionTheme === "bold-tiktok"
                    ? "rounded-[6px] bg-black/85 text-[13px] font-black tracking-tight text-white uppercase"
                    : "rounded-[8px] bg-[#FAF7F0]/95 font-serif text-[13px] font-semibold text-[#13233A]"
              }`}
            >
              {captionAccent && captionText.includes(captionAccent) ? (
                <>
                  {captionText.split(captionAccent)[0]}
                  <span style={{ color: brand.palette.accent }}>{captionAccent}</span>
                  {captionText.split(captionAccent).slice(1).join(captionAccent)}
                </>
              ) : (
                captionText
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
