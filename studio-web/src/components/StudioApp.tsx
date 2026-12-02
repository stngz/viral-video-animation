"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Clapperboard,
  Download,
  Film,
  ImagePlus,
  Layers,
  LogOut,
  Mic,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Youtube,
} from "lucide-react";
import {
  DEFAULT_BRAND_BRAINS,
  DEFAULT_TEXTURES,
  LIGHTING_MOODS,
  MUSIC_MOODS,
  REFERENCE_ROLES,
  SHARED_STYLE_PRESETS,
  VOICE_OPTIONS,
} from "@/lib/presets";
import type {
  AtmosphereId,
  BrandBrain,
  CameraMoveId,
  CaptionThemeId,
  CharacterAction3D,
  ChatMessage,
  LightingMoodId,
  MusicMoodId,
  ProjectChat,
  PropType3D,
  ReferenceItem,
  ReferenceRole,
  RenderJob,
  RenderModeId,
  SceneTemplate3D,
  StoryboardScene,
  StyleLaneId,
  TextureSwatch,
  VisualReference,
  VoiceName,
} from "@/lib/types";
import { LiveStage3D } from "./LiveStage3D";
import { StoryboardStage } from "./StoryboardStage";

interface StudioAppProps {
  userEmail: string;
  userName: string;
  isGoogleAuth: boolean;
  onSignOut: () => Promise<void>;
}

type CenterTab = "director" | "script" | "scenes" | "queue";
type StageMode = "storyboard" | "sandbox-3d";

const STORAGE_KEY = "shekin_creative_studio_v2";

const DEFAULT_DELIVERY_PROMPT =
  "Read in a warm, confident, crisp modern commercial-storyteller voice at a natural engaging pace. Honor the emotional tone cues in angle brackets without reading the bracketed tags aloud.";

const STARTER_SHIFT_SCRIPT = `<tense> Ten at night. Room four needs fresh towels—and a seven AM airport ride. Reception types "noted" on WhatsApp. <serious> Six hours later, that five-star stay is completely ruined.

<steady> Here is why. Day shift clocks out and takes the phone home. Night shift walks in blind—forty-seven unread chats, zero handover, and no idea who promised what.

<confident> Now rewind. Same room. One sleek QR card on the bedside table. No app to download.

<revelatory> Every request lands on one live staff desk—visible across every shift, from confirmed to done. Guests see every step. Owners see everything live.

<confident> Stop losing five-star stays in WhatsApp. Visit shekin dot app, or comment DEMO to try it on your own phone.`;

/** Parse JSON safely so non-JSON platform errors (e.g. timeouts) still produce a clean message */
async function safeJson(res: Response): Promise<Record<string, any>> {
  const txt = await res.text();
  try {
    return txt ? JSON.parse(txt) : {};
  } catch {
    return {
      error: res.ok
        ? "Unexpected non-JSON response from server."
        : `Server returned HTTP ${res.status}: ${txt.slice(0, 140).trim() || "Request timed out — please retry."}`,
    };
  }
}

/** Compress uploaded reference images client-side so multiple references stay crisp & fast */
async function compressImageFile(file: File, maxDim = 1080): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = () => reject(new Error("Invalid image"));
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function renderFormattedMessage(text: string) {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    if (trimmed === "---" || trimmed === "***") {
      return <hr key={lineIdx} className="my-3 border-[var(--border)]" />;
    }
    if (!trimmed) return <div key={lineIdx} className="h-2" />;

    const isBullet = /^[-*•]\s+/.test(trimmed);
    const body = isBullet ? trimmed.replace(/^[-*•]\s+/, "") : line;
    const parts = body.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);

    const nodes = parts.map((p, i) => {
      if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
        return (
          <strong key={i} className="font-semibold text-[var(--ink)]">
            {p.slice(2, -2)}
          </strong>
        );
      }
      if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
        return (
          <em key={i} className="italic text-[var(--ink)]/90">
            {p.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={i}>{p}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex gap-2 pl-1">
          <span className="text-[var(--muted)]">•</span>
          <span className="flex-1">{nodes}</span>
        </div>
      );
    }
    return <p key={lineIdx}>{nodes}</p>;
  });
}

function makeInitialChat(brand: BrandBrain, starterScript = ""): ProjectChat {
  const style = SHARED_STYLE_PRESETS.find((s) => s.id === brand.defaultStyle) || SHARED_STYLE_PRESETS[0];
  return {
    id: `chat_${brand.id}_${Date.now()}`,
    projectId: brand.id,
    title: brand.id === "shekin" ? "10pm shift handover" : `New ${brand.name} short`,
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: `m_welcome_${brand.id}`,
        role: "assistant",
        content: `Loaded the **${brand.name}** brain (${brand.market}). Upload one or more **style, character, or set references** on the right, paste a YouTube link, or ask for hooks — then move through **Script & voice → Scenes → Queue** to render.`,
        createdAt: new Date().toISOString(),
      },
    ],
    script: starterScript,
    voice: brand.defaultVoice,
    voiceStylePrompt: DEFAULT_DELIVERY_PROMPT,
    captions: [],
    scenes: [],
    selectedRefIds: [],
    musicMood: brand.id === "bba" ? "warm-piano" : "afro-lounge",
    endCardHeadline: brand.name,
    endCardSubline: brand.tagline,
    endCardCta: brand.cta,
    styleId: brand.defaultStyle,
    lightingId: brand.defaultLighting,
    captionTheme: style.captionTheme,
    wallTextureId: style.defaultWallId,
    floorTextureId: style.defaultFloorId,
    accentTextureId: style.defaultAccentId,
  };
}

export const StudioApp: React.FC<StudioAppProps> = ({
  userEmail,
  userName,
  isGoogleAuth,
  onSignOut,
}) => {
  const [brands, setBrands] = useState<BrandBrain[]>(DEFAULT_BRAND_BRAINS);
  const [activeProjectId, setActiveProjectId] = useState<string>("shekin");
  const [chats, setChats] = useState<ProjectChat[]>(() => [
    makeInitialChat(DEFAULT_BRAND_BRAINS[0], STARTER_SHIFT_SCRIPT),
    makeInitialChat(DEFAULT_BRAND_BRAINS[1]),
  ]);
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [visualRefs, setVisualRefs] = useState<VisualReference[]>([]);
  const [textures] = useState<TextureSwatch[]>(DEFAULT_TEXTURES);
  const [ytReferences, setYtReferences] = useState<ReferenceItem[]>([]);
  const [jobs, setJobs] = useState<RenderJob[]>([]);

  const [tab, setTab] = useState<CenterTab>("director");
  const [stageMode, setStageMode] = useState<StageMode>("storyboard");
  const [uploadRole, setUploadRole] = useState<ReferenceRole>("style-texture");
  const [selectedSceneIdx, setSelectedSceneIdx] = useState<number | undefined>(undefined);
  const [showBrainEditor, setShowBrainEditor] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newProjTagline, setNewProjTagline] = useState("");
  const [newProjMarket, setNewProjMarket] = useState("");

  const [prompt, setPrompt] = useState("");
  const [ytInput, setYtInput] = useState("");
  const [showYtBar, setShowYtBar] = useState(false);
  const [sending, setSending] = useState(false);
  const [analyzingRef, setAnalyzingRef] = useState(false);
  const [generatingTts, setGeneratingTts] = useState(false);
  const [aligning, setAligning] = useState(false);
  const [planningScenes, setPlanningScenes] = useState(false);
  const [generatingAllScenes, setGeneratingAllScenes] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const multiRefInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate persisted state from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.brands) && saved.brands.length) setBrands(saved.brands);
        if (Array.isArray(saved.chats) && saved.chats.length) setChats(saved.chats);
        if (Array.isArray(saved.visualRefs)) setVisualRefs(saved.visualRefs);
        if (Array.isArray(saved.ytReferences)) setYtReferences(saved.ytReferences);
        if (saved.activeProjectId) setActiveProjectId(saved.activeProjectId);
        if (saved.activeChatId) setActiveChatId(saved.activeChatId);
      }
    } catch {}
  }, []);

  // Persist lightweight metadata (strip heavy audio/scene data URLs so localStorage never overflows)
  useEffect(() => {
    try {
      const lightChats = chats.map((c) => ({
        ...c,
        audioDataUrl: undefined,
        scenes: (c.scenes || []).map((s) => ({ ...s, imageDataUrl: undefined })),
      }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          brands,
          chats: lightChats,
          visualRefs: visualRefs.slice(0, 8),
          ytReferences: ytReferences.slice(0, 10),
          activeProjectId,
          activeChatId,
        })
      );
    } catch {}
  }, [brands, chats, visualRefs, ytReferences, activeProjectId, activeChatId]);

  const refreshJobs = async () => {
    try {
      const res = await fetch("/api/jobs");
      if (res.ok) {
        const data = await safeJson(res);
        setJobs(data.jobs || []);
      }
    } catch {}
  };

  useEffect(() => {
    refreshJobs();
  }, []);

  const activeBrand = useMemo(
    () => brands.find((b) => b.id === activeProjectId) || brands[0],
    [brands, activeProjectId]
  );

  const projectChats = useMemo(
    () => chats.filter((c) => c.projectId === activeBrand.id),
    [chats, activeBrand.id]
  );

  const activeChat = useMemo(() => {
    const found = projectChats.find((c) => c.id === activeChatId);
    return found || projectChats[0] || chats[0];
  }, [projectChats, activeChatId, chats]);

  useEffect(() => {
    if (activeChat && activeChat.id !== activeChatId) {
      setActiveChatId(activeChat.id);
    }
  }, [activeChat, activeChatId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length, tab]);

  const updateActiveChat = (patch: Partial<ProjectChat>) => {
    if (!activeChat) return;
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
      )
    );
  };

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 5000);
  };

  const activeRefs = useMemo(() => {
    const ids = new Set(activeChat?.selectedRefIds || []);
    return visualRefs.filter((r) => ids.has(r.id));
  }, [visualRefs, activeChat?.selectedRefIds]);

  const activeStyle =
    SHARED_STYLE_PRESETS.find((s) => s.id === activeChat?.styleId) || SHARED_STYLE_PRESETS[0];
  const activeLighting =
    LIGHTING_MOODS.find((l) => l.id === activeChat?.lightingId) || LIGHTING_MOODS[0];
  const wallTexture = textures.find((t) => t.id === activeChat?.wallTextureId) || textures[0];
  const floorTexture = textures.find((t) => t.id === activeChat?.floorTextureId) || textures[4];
  const accentTexture = textures.find((t) => t.id === activeChat?.accentTextureId) || textures[7];

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const existing = chats.filter((c) => c.projectId === projectId);
    if (existing.length === 0) {
      const b = brands.find((x) => x.id === projectId) || brands[0];
      const fresh = makeInitialChat(b);
      setChats((prev) => [fresh, ...prev]);
      setActiveChatId(fresh.id);
    } else {
      setActiveChatId(existing[0].id);
    }
  };

  const handleCreateChat = () => {
    const fresh = makeInitialChat(activeBrand);
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setTab("director");
  };

  const handleCreateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const id =
      newProjName.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-3);
    const newBrand: BrandBrain = {
      id,
      name: newProjName.trim(),
      tagline: newProjTagline.trim() || "Short-form video project",
      market: newProjMarket.trim() || "Social vertical video",
      palette: { primary: "#141417", accent: "#C9A55C", paper: "#F4F4F6" },
      cta: "Follow for more",
      defaultVoice: "Orus",
      defaultStyle: "claymation-miniature",
      defaultLighting: "night-lamp",
      rules: ["Open with a strong curiosity hook in the first 3 seconds."],
      forbidden: ["No generic AI filler lines."],
    };
    setBrands((prev) => [...prev, newBrand]);
    const freshChat = makeInitialChat(newBrand);
    setChats((prev) => [freshChat, ...prev]);
    setActiveProjectId(id);
    setActiveChatId(freshChat.id);
    setNewProjName("");
    setNewProjTagline("");
    setNewProjMarket("");
    setShowNewProject(false);
  };

  // Multi-file Visual Reference Upload (Style/Texture, Character, Set/Lighting, Prop)
  const handleUploadReferences = async (files: FileList) => {
    const added: VisualReference[] = [];
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await compressImageFile(file, 1080);
        const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 28);
        added.push({
          id: `vref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName || "Visual reference",
          role: uploadRole,
          imageUrl: dataUrl,
          projectId: "shared",
          createdAt: new Date().toISOString(),
        });
      } catch {}
    }
    if (!added.length) return;
    setVisualRefs((prev) => [...added, ...prev]);
    updateActiveChat({
      selectedRefIds: [...(activeChat?.selectedRefIds || []), ...added.map((a) => a.id)],
    });
    showToast(
      `Added ${added.length} ${uploadRole.replace("-", " ")} reference${added.length > 1 ? "s" : ""} — will guide every generated scene.`
    );

    // Auto-analyze the first newly uploaded sheet so the Director knows its exact clay/texture/lighting DNA
    try {
      setAnalyzingRef(true);
      const res = await fetch("/api/analyze-reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "image", imageDataUrl: added[0].imageUrl }),
      });
      const data = await safeJson(res);
      if (res.ok && data.analysis) {
        updateActiveChat({
          messages: [
            ...activeChat.messages,
            {
              id: `ref_msg_${Date.now()}`,
              role: "assistant",
              content: `Locked reference sheet **${added[0].name}** (${uploadRole.replace("-", " ")}):\n- **Textures:** ${data.analysis.textures}\n- **Lighting:** ${data.analysis.lighting}\n- **Palette:** ${(data.analysis.palette || []).join(", ")}\n\nThis reference is active in your Scene Generator — every generated shot will inherit this look.`,
              createdAt: new Date().toISOString(),
            },
          ],
          styleId: data.analysis.recommendedStyle || activeChat.styleId,
          lightingId: data.analysis.recommendedLighting || activeChat.lightingId,
        });
      }
    } catch {
      // Non-fatal
    } finally {
      setAnalyzingRef(false);
    }
  };

  const toggleRefSelection = (refId: string) => {
    const curr = activeChat?.selectedRefIds || [];
    const next = curr.includes(refId) ? curr.filter((x) => x !== refId) : [...curr, refId];
    updateActiveChat({ selectedRefIds: next });
  };

  const deleteRef = (refId: string) => {
    setVisualRefs((prev) => prev.filter((r) => r.id !== refId));
    updateActiveChat({
      selectedRefIds: (activeChat?.selectedRefIds || []).filter((x) => x !== refId),
    });
  };

  // Director Chat
  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim() || sending || !activeChat) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: prompt.trim(),
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...activeChat.messages, userMsg];
    const autoTitle =
      activeChat.messages.length <= 1 ? prompt.trim().slice(0, 34) : activeChat.title;

    updateActiveChat({ messages: nextMessages, title: autoTitle });
    setPrompt("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: activeBrand,
          messages: nextMessages,
          activeStyleName: activeStyle.name,
          activeWallName:
            activeRefs.length > 0
              ? activeRefs.map((r) => `${r.role}:${r.name}`).join(", ")
              : wallTexture.name,
          activeFloorName: floorTexture.name,
          activeLightingName: activeLighting.name,
          currentScript: activeChat.script,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Director request failed");

      updateActiveChat({
        messages: [
          ...nextMessages,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            content: data.reply,
            extractedScript: data.extractedScript,
            createdAt: new Date().toISOString(),
          },
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach Gemini";
      updateActiveChat({
        messages: [
          ...nextMessages,
          {
            id: `e_${Date.now()}`,
            role: "assistant",
            content: `Director API error: ${msg}`,
            createdAt: new Date().toISOString(),
          },
        ],
      });
    } finally {
      setSending(false);
    }
  };

  // YouTube Reference Analyzer
  const handleAnalyzeYouTube = async () => {
    if (!ytInput.trim() || analyzingRef) return;
    setAnalyzingRef(true);
    try {
      const res = await fetch("/api/analyze-reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "youtube", youtubeUrl: ytInput.trim() }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "YouTube analysis failed");

      const refItem: ReferenceItem = {
        id: `yt_${Date.now()}`,
        kind: "youtube",
        title: data.analysis.title || "YouTube style study",
        url: ytInput.trim(),
        analysis: data.analysis,
        createdAt: new Date().toISOString(),
      };
      setYtReferences((prev) => [refItem, ...prev]);
      updateActiveChat({
        messages: [
          ...activeChat.messages,
          {
            id: `yt_msg_${Date.now()}`,
            role: "assistant",
            content: `YouTube reference analyzed: **${refItem.title}**\n- **Hook:** ${refItem.analysis.hookFormula}\n- **Pacing:** ${refItem.analysis.pacing}\n- **Lighting:** ${refItem.analysis.lighting}\n- **Textures:** ${refItem.analysis.textures}`,
            referenceUrl: ytInput.trim(),
            createdAt: new Date().toISOString(),
          },
        ],
        styleId: refItem.analysis.recommendedStyle || activeChat.styleId,
        lightingId: refItem.analysis.recommendedLighting || activeChat.lightingId,
      });
      setYtInput("");
      setShowYtBar(false);
      showToast(`Extracted look & pacing from "${refItem.title}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "YouTube analysis failed.");
    } finally {
      setAnalyzingRef(false);
    }
  };

  // AI Studio Voiceover
  const handleGenerateTts = async () => {
    if (!activeChat?.script.trim() || generatingTts) return;
    setGeneratingTts(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script: activeChat.script,
          voice: activeChat.voice,
          stylePrompt: activeChat.voiceStylePrompt,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "TTS failed");
      updateActiveChat({
        audioDataUrl: data.audioDataUrl,
        audioDurationSec: data.durationSec,
      });
      showToast(`Generated ${data.voice} voiceover (${data.durationSec}s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Voiceover generation failed.");
    } finally {
      setGeneratingTts(false);
    }
  };

  // Sync Captions
  const handleAlignCaptions = async () => {
    if (!activeChat?.audioDataUrl || aligning) return;
    setAligning(true);
    try {
      const res = await fetch("/api/align-captions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioDataUrl: activeChat.audioDataUrl,
          script: activeChat.script,
          durationSec: activeChat.audioDurationSec || 55,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Alignment failed");
      updateActiveChat({ captions: data.captions || [] });
      showToast(`Synced ${(data.captions || []).length} caption chunks — ready to plan scenes.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Caption alignment failed.");
    } finally {
      setAligning(false);
    }
  };

  // Plan Storyboard Scenes from Script + Captions + ALL Active References
  const handlePlanScenes = async () => {
    if (!activeChat?.script.trim() || planningScenes) return;
    setPlanningScenes(true);
    try {
      const res = await fetch("/api/plan-scenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: activeBrand,
          script: activeChat.script,
          captions: activeChat.captions,
          durationSec: activeChat.audioDurationSec || Math.max(30, Math.round(wordCount / 2.35)),
          renderMode: activeChat.renderMode || "ai-frames",
          styleId: activeChat.styleId,
          lightingId: activeChat.lightingId,
          references: activeRefs,
          targetSceneCount: 12,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Scene planning failed");
      updateActiveChat({
        scenes: data.scenes || [],
        musicMood: data.musicMood || activeChat.musicMood,
        endCardHeadline: data.endCardHeadline || activeChat.endCardHeadline,
        endCardSubline: data.endCardSubline || activeChat.endCardSubline,
        endCardCta: data.endCardCta || activeChat.endCardCta,
      });
      setTab("scenes");
      showToast(`Planned ${(data.scenes || []).length} beat-matched scenes using ${activeRefs.length} reference sheet(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Scene planning failed.");
    } finally {
      setPlanningScenes(false);
    }
  };

  // Generate ONE Scene Frame (locked to all uploaded references + Scene 1 anchor)
  const generateSingleScene = async (
    sceneIdx: number,
    scenesSnapshot: StoryboardScene[],
    anchorUrl?: string
  ): Promise<string | undefined> => {
    const sc = scenesSnapshot[sceneIdx];
    if (!sc) return undefined;

    const mark = (patch: Partial<StoryboardScene>) => {
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== activeChat.id) return c;
          const next = [...c.scenes];
          if (next[sceneIdx]) next[sceneIdx] = { ...next[sceneIdx], ...patch };
          return { ...c, scenes: next };
        })
      );
    };

    mark({ status: "generating", error: undefined });
    try {
      const res = await fetch("/api/generate-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visualPrompt: sc.visualPrompt,
          styleId: activeChat.styleId,
          lightingId: activeChat.lightingId,
          references: activeRefs,
          anchorImageUrl: anchorUrl,
          sceneIndex: sceneIdx + 1,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Scene image generation failed");
      mark({ status: "ready", imageDataUrl: data.imageDataUrl });
      setStageMode("storyboard");
      setSelectedSceneIdx(sceneIdx);
      return data.imageDataUrl;
    } catch (err) {
      mark({
        status: "error",
        error: err instanceof Error ? err.message : "Generation failed",
      });
      return undefined;
    }
  };

  // Generate ALL Planned Scene Frames sequentially (chaining Scene 1 as continuity anchor)
  const handleGenerateAllScenes = async () => {
    if (!activeChat?.scenes.length || generatingAllScenes) return;
    setGeneratingAllScenes(true);
    let anchor = activeChat.scenes[0]?.imageDataUrl;
    const snap = [...activeChat.scenes];
    for (let i = 0; i < snap.length; i++) {
      const url = await generateSingleScene(i, snap, i === 0 ? undefined : anchor);
      if (i === 0 && url) anchor = url;
    }
    setGeneratingAllScenes(false);
    showToast("All storyboard frames generated — hit Play on the right to preview with your voiceover.");
  };

  // Queue Local Laptop Render Job (supports BOTH AI Frames & $0 Procedural 3D Remotion!)
  const handleQueueRender = async () => {
    if (!activeChat?.script.trim() || queueing) return;
    const mode: RenderModeId = activeChat.renderMode || "ai-frames";
    const readyCount =
      mode === "procedural-3d"
        ? activeChat.scenes.length
        : activeChat.scenes.filter((s) => Boolean(s.imageDataUrl)).length;
    if (readyCount === 0) {
      setTab("scenes");
      showToast(
        mode === "procedural-3d"
          ? 'Click "Plan scenes" in the Scenes tab before queueing your Procedural 3D Remotion render.'
          : 'Plan and generate (or upload) your scene frames in the Scenes tab—or switch to "Procedural 3D ($0)"—before queueing.'
      );
      return;
    }
    setQueueing(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeBrand.id,
          projectName: activeBrand.name,
          chatId: activeChat.id,
          title: activeChat.title,
          renderMode: mode,
          styleId: activeChat.styleId,
          lightingId: activeChat.lightingId,
          captionTheme: activeChat.captionTheme,
          musicMood: activeChat.musicMood,
          brandPalette: activeBrand.palette,
          endCardHeadline: activeChat.endCardHeadline,
          endCardSubline: activeChat.endCardSubline,
          endCardCta: activeChat.endCardCta,
          voice: activeChat.voice,
          durationSec: activeChat.audioDurationSec || 55,
          script: activeChat.script,
          captions: activeChat.captions,
          scenes: activeChat.scenes,
          audioDataUrl: activeChat.audioDataUrl,
          wallTexture,
          floorTexture,
          accentTexture,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Could not queue job");
      await refreshJobs();
      setTab("queue");
      showToast(
        `Queued ${data.job.id} (${readyCount} ${mode === "procedural-3d" ? "Procedural 3D" : "AI"} scenes + ${activeChat.voice} audio) for Remotion render.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to queue render.");
    } finally {
      setQueueing(false);
    }
  };

  const handleDownloadJobJson = (job: RenderJob) => {
    const blob = new Blob([JSON.stringify(job, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${job.id}_job.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${job.id}_job.json — drop into studio-web/data/jobs/${job.id}/job.json and run npm.cmd run worker.`);
  };

  const wordCount = useMemo(() => {
    const clean = (activeChat?.script || "").replace(/<[^>]+>/g, " ").trim();
    return clean ? clean.split(/\s+/).length : 0;
  }, [activeChat?.script]);
  const estSec = Math.round(wordCount / 2.35);
  const activeRenderMode: RenderModeId = activeChat?.renderMode || "ai-frames";
  const readySceneCount =
    activeRenderMode === "procedural-3d"
      ? (activeChat?.scenes || []).length
      : (activeChat?.scenes || []).filter((s) => Boolean(s.imageDataUrl)).length;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      {/* Multi-file Visual Reference uploader */}
      <input
        ref={multiRefInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleUploadReferences(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ================================================================= */}
      {/* LEFT RAIL: Brand Brains & Per-Project Chats                       */}
      {/* ================================================================= */}
      <aside className="flex w-[248px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
        <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[12px] font-bold text-[var(--accent-ink)]">
              S
            </div>
            <span className="text-[14px] font-semibold tracking-tight">Studio</span>
          </div>
          <button
            type="button"
            onClick={handleCreateChat}
            className="studio-btn flex items-center gap-1 rounded-[8px] border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--ink)] hover:bg-[var(--surface-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New chat
          </button>
        </div>

        {/* Projects (Brand Brains) */}
        <div className="border-b border-[var(--border)] p-3">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="text-[12px] font-medium text-[var(--muted)]">Projects</span>
            <button
              type="button"
              onClick={() => setShowNewProject((v) => !v)}
              className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
            >
              + Add
            </button>
          </div>

          {showNewProject && (
            <form
              onSubmit={handleCreateBrand}
              className="mb-2.5 space-y-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-2.5"
            >
              <input
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="Project name"
                className="w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] outline-none"
              />
              <input
                value={newProjTagline}
                onChange={(e) => setNewProjTagline(e.target.value)}
                placeholder="What it is (1 line)"
                className="w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] outline-none"
              />
              <input
                value={newProjMarket}
                onChange={(e) => setNewProjMarket(e.target.value)}
                placeholder="Audience / market"
                className="w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] outline-none"
              />
              <button
                type="submit"
                className="studio-btn w-full rounded-[8px] bg-[var(--accent)] py-1.5 text-[12px] font-medium text-[var(--accent-ink)]"
              >
                Create project brain
              </button>
            </form>
          )}

          <div className="space-y-0.5">
            {brands.map((b) => {
              const selected = b.id === activeBrand.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectProject(b.id)}
                  className={`studio-btn flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-[13px] ${
                    selected
                      ? "bg-[var(--surface-hover)] font-medium text-[var(--ink)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20"
                      style={{ backgroundColor: b.palette.accent }}
                    />
                    <span className="truncate">{b.name}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowBrainEditor((v) => !v)}
            className="mt-2 flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-[12px] text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]"
          >
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {activeBrand.name} brain
            </span>
            <span className="tabular-nums text-[11px]">{activeBrand.rules.length}</span>
          </button>
        </div>

        {/* Chats scoped to active project */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-2 px-1.5 text-[12px] font-medium text-[var(--muted)]">
            {activeBrand.name} chats
          </div>
          <div className="space-y-0.5">
            {projectChats.map((c) => {
              const active = c.id === activeChat?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveChatId(c.id)}
                  className={`studio-btn block w-full truncate rounded-[8px] px-2.5 py-2 text-left text-[13px] ${
                    active
                      ? "bg-[var(--surface-hover)] text-[var(--ink)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]"
                  }`}
                >
                  {c.title}
                </button>
              );
            })}
          </div>
        </div>

        {/* Account footer */}
        <div className="flex items-center justify-between border-t border-[var(--border)] px-3.5 py-3">
          <div className="min-w-0">
            <div className="truncate text-[12px] font-medium text-[var(--ink)]">{userName}</div>
            <div className="truncate text-[11px] text-[var(--muted)]">{userEmail}</div>
          </div>
          {isGoogleAuth && (
            <button
              type="button"
              title="Sign out"
              onClick={onSignOut}
              className="studio-btn rounded-[8px] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* CENTER WORKSPACE: Director · Script & Voice · Scenes · Queue      */}
      {/* ================================================================= */}
      <main className="flex min-w-0 flex-1 flex-col bg-[var(--bg)]">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] px-5">
          <input
            value={activeChat?.title || ""}
            onChange={(e) => updateActiveChat({ title: e.target.value })}
            className="min-w-0 flex-1 truncate bg-transparent text-[14px] font-semibold text-[var(--ink)] outline-none focus:underline"
            aria-label="Chat title"
          />

          <div className="flex shrink-0 items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 text-[13px]">
            {(
              [
                ["director", "Director"],
                ["script", "Script & voice"],
                ["scenes", `Scenes (${readySceneCount}/${activeChat?.scenes.length || 0})`],
                ["queue", `Queue (${jobs.length})`],
              ] as [CenterTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`studio-btn whitespace-nowrap rounded-[7px] px-2.5 py-1 ${
                  tab === id
                    ? "bg-[var(--surface-hover)] font-medium text-[var(--ink)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {notice && (
          <div className="border-b border-[var(--border)] bg-[var(--surface)] px-5 py-2 text-[13px] text-[var(--ink)]">
            {notice}
          </div>
        )}

        {showBrainEditor && (
          <section className="border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  {activeBrand.name} brand brain
                </h2>
                <p className="text-[13px] text-[var(--muted)]">{activeBrand.tagline}</p>
                <div className="grid gap-3 pt-1 text-[12px] md:grid-cols-2">
                  <div>
                    <div className="mb-1 font-medium text-[var(--ink)]">Active rules</div>
                    <ul className="space-y-1 text-[var(--muted)]">
                      {activeBrand.rules.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mb-1 font-medium text-[var(--ink)]">Guardrails</div>
                    <ul className="space-y-1 text-[var(--muted)]">
                      {activeBrand.forbidden.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBrainEditor(false)}
                className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
              >
                Close
              </button>
            </div>
          </section>
        )}

        {/* TAB 1: DIRECTOR CHAT */}
        {tab === "director" && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-6 py-6">
              <div className="mx-auto max-w-[740px] space-y-6">
                {activeChat?.messages.map((m) => (
                  <div
                    key={m.id}
                    className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
                  >
                    <div
                      className={
                        m.role === "user"
                          ? "max-w-[82%] rounded-[14px] bg-[var(--surface-raised)] px-4 py-3 text-[14px] leading-relaxed text-[var(--ink)]"
                          : "max-w-[92%] space-y-3 text-[14px] leading-relaxed text-[var(--ink)]"
                      }
                    >
                      <div className="space-y-1">
                        {m.role === "assistant" ? renderFormattedMessage(m.content) : m.content}
                      </div>
                      {m.extractedScript && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              updateActiveChat({ script: m.extractedScript || "" });
                              setTab("script");
                              showToast("Script loaded into Script & voice.");
                            }}
                            className="studio-btn inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--accent)] px-3 py-1.5 text-[12px] font-medium text-[var(--accent-ink)]"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Send script to voiceover
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {(sending || analyzingRef) && (
                  <div className="text-[13px] text-[var(--muted)]">
                    {analyzingRef ? "Analyzing visual reference..." : "Thinking..."}
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            </div>

            <div className="border-t border-[var(--border)] px-6 py-4">
              <div className="mx-auto max-w-[740px] space-y-2.5">
                {showYtBar && (
                  <div className="flex items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                    <Youtube className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                    <input
                      value={ytInput}
                      onChange={(e) => setYtInput(e.target.value)}
                      placeholder="Paste a public YouTube URL to dissect its hook, pacing, lighting, and textures..."
                      className="flex-1 bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--subtle)]"
                    />
                    <button
                      type="button"
                      disabled={analyzingRef || !ytInput.trim()}
                      onClick={handleAnalyzeYouTube}
                      className="studio-btn rounded-[8px] bg-[var(--accent)] px-3 py-1 text-[12px] font-medium text-[var(--accent-ink)] disabled:opacity-40"
                    >
                      {analyzingRef ? "Watching..." : "Analyze video"}
                    </button>
                  </div>
                )}

                <form
                  onSubmit={handleSendMessage}
                  className="rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-3"
                >
                  <textarea
                    rows={2}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={`Ask the ${activeBrand.name} director for ideas, a script, or a visual concept...`}
                    className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[var(--ink)] outline-none placeholder:text-[var(--subtle)]"
                  />
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowYtBar((v) => !v)}
                        className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                      >
                        <Youtube className="h-3.5 w-3.5" />
                        YouTube reference
                      </button>
                      <button
                        type="button"
                        onClick={() => multiRefInputRef.current?.click()}
                        className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        Upload references
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={sending || !prompt.trim()}
                      className="studio-btn flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-35"
                      aria-label="Send message"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SCRIPT & AI STUDIO VOICEOVER */}
        {tab === "script" && (
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-[760px] space-y-6">
              <div className="flex items-end justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--ink)]">
                    Voiceover script
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                    Use angle brackets like &lt;tense&gt; or &lt;warm&gt; for AI Studio pacing cues.
                  </p>
                </div>
                <div className="tabular-nums text-[12px] text-[var(--muted)]">
                  {wordCount} words · ~{estSec}s
                </div>
              </div>

              <textarea
                rows={10}
                value={activeChat?.script || ""}
                onChange={(e) => updateActiveChat({ script: e.target.value })}
                placeholder="Write or paste your script here, or generate one in the Director tab..."
                className="w-full rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-[14px] leading-relaxed text-[var(--ink)] outline-none focus:border-white/30"
              />

              <div className="space-y-4 border-t border-[var(--border)] pt-5">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">
                      AI Studio voice
                    </label>
                    <select
                      value={activeChat?.voice || "Orus"}
                      onChange={(e) => updateActiveChat({ voice: e.target.value as VoiceName })}
                      className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.id} — {v.tone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">
                      Delivery instruction
                    </label>
                    <input
                      value={activeChat?.voiceStylePrompt || ""}
                      onChange={(e) => updateActiveChat({ voiceStylePrompt: e.target.value })}
                      className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={generatingTts || !activeChat?.script.trim()}
                    onClick={handleGenerateTts}
                    className="studio-btn inline-flex items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 py-2.5 text-[13px] font-medium text-[var(--accent-ink)] disabled:opacity-40"
                  >
                    <Mic className="h-4 w-4" />
                    {generatingTts
                      ? "Generating voiceover..."
                      : `Generate ${activeChat?.voice} voiceover`}
                  </button>

                  {activeChat?.audioDataUrl && (
                    <button
                      type="button"
                      disabled={aligning}
                      onClick={handleAlignCaptions}
                      className="studio-btn inline-flex items-center gap-2 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-2.5 text-[13px] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                    >
                      <Layers className="h-4 w-4" />
                      {aligning ? "Syncing captions..." : "Sync captions"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={planningScenes || !activeChat?.script.trim()}
                    onClick={handlePlanScenes}
                    className="studio-btn inline-flex items-center gap-2 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-2.5 text-[13px] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                  >
                    <Clapperboard className="h-4 w-4" />
                    {planningScenes ? "Planning scenes..." : "Plan scenes next →"}
                  </button>
                </div>

                {activeChat?.audioDataUrl && (
                  <div className="flex items-center gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3">
                    <audio controls src={activeChat.audioDataUrl} className="h-9 flex-1" />
                    <span className="tabular-nums text-[12px] text-[var(--muted)]">
                      {activeChat.audioDurationSec}s
                    </span>
                    <a
                      href={activeChat.audioDataUrl}
                      download={`${activeChat.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.wav`}
                      className="studio-btn rounded-[8px] border border-[var(--border)] p-2 text-[var(--muted)] hover:text-[var(--ink)]"
                      title="Download WAV"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  </div>
                )}

                {activeChat?.captions.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-4">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[var(--ink)]">Synced captions</span>
                      <span className="tabular-nums text-[12px] text-[var(--muted)]">
                        {activeChat.captions.length} chunks · 30 fps
                      </span>
                    </div>
                    <div className="max-h-[210px] divide-y divide-[var(--border)] overflow-y-auto rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                      {activeChat.captions.map((c, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-3 py-2 text-[12px]"
                        >
                          <span className="tabular-nums text-[var(--muted)]">
                            {(c.startF / 30).toFixed(1)}s – {(c.endF / 30).toFixed(1)}s
                          </span>
                          <span className="flex-1 px-4 font-medium text-[var(--ink)]">
                            {c.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REAL STORYBOARD SCENES & REFERENCE-CONSISTENT FRAME GENERATOR */}
        {tab === "scenes" && (
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-[820px] space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--ink)]">
                    Storyboard scenes
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                    {activeRenderMode === "procedural-3d"
                      ? "Procedural 3D Mode ($0 forever): Three.js + Remotion builds every room, character action, prop & camera move locally."
                      : activeRefs.length > 0
                        ? `AI Frames Mode (Vercel AI Gateway + Google Flow upload) · Locked to ${activeRefs.length} reference(s).`
                        : "AI Frames Mode: uses Vercel AI Gateway 1-click generation or Copy prompt + Upload frame (Google Flow)."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Render Engine Mode Switcher: AI Frames vs Procedural 3D ($0) */}
                  <div className="flex items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[12px]">
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveChat({ renderMode: "ai-frames" });
                        setStageMode("storyboard");
                      }}
                      className={`studio-btn rounded-[8px] px-2.5 py-1.5 ${
                        activeRenderMode === "ai-frames"
                          ? "bg-[var(--surface-hover)] font-medium text-[var(--ink)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      AI Frames
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveChat({
                          renderMode: "procedural-3d",
                          scenes: (activeChat?.scenes || []).map((s) => ({
                            ...s,
                            status: "ready",
                            error: undefined,
                          })),
                        });
                        setStageMode("sandbox-3d");
                        showToast("Switched to Procedural 3D Mode ($0) — Remotion Three.js renders all scenes locally!");
                      }}
                      className={`studio-btn rounded-[8px] px-2.5 py-1.5 ${
                        activeRenderMode === "procedural-3d"
                          ? "bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      Procedural 3D ($0)
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={planningScenes || !activeChat?.script.trim()}
                    onClick={handlePlanScenes}
                    className="studio-btn inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-2 text-[13px] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                  >
                    <Clapperboard className="h-4 w-4" />
                    {planningScenes ? "Planning..." : activeChat?.scenes.length ? "Re-plan scenes" : "Plan scenes"}
                  </button>

                  {activeChat?.scenes.length > 0 && activeRenderMode === "ai-frames" && (
                    <button
                      type="button"
                      disabled={generatingAllScenes}
                      onClick={handleGenerateAllScenes}
                      className="studio-btn inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-[var(--accent-ink)] disabled:opacity-40"
                    >
                      <Wand2 className="h-4 w-4" />
                      {generatingAllScenes ? "Generating frames..." : "Generate all frames"}
                    </button>
                  )}
                </div>
              </div>

              {/* Score & End Card controls */}
              <div className="grid gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--muted)]">Score mood</label>
                  <select
                    value={activeChat?.musicMood || "warm-piano"}
                    onChange={(e) =>
                      updateActiveChat({ musicMood: e.target.value as MusicMoodId })
                    }
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] outline-none"
                  >
                    {MUSIC_MOODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--muted)]">
                    End card headline
                  </label>
                  <input
                    value={activeChat?.endCardHeadline || ""}
                    onChange={(e) => updateActiveChat({ endCardHeadline: e.target.value })}
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--muted)]">
                    End card CTA
                  </label>
                  <input
                    value={activeChat?.endCardCta || ""}
                    onChange={(e) => updateActiveChat({ endCardCta: e.target.value })}
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] outline-none"
                  />
                </div>
              </div>

              {activeChat?.scenes.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] py-14 text-center">
                  <p className="text-[14px] font-medium text-[var(--ink)]">No scenes planned yet</p>
                  <p className="mt-1 text-[13px] text-[var(--muted)]">
                    Click &ldquo;Plan scenes&rdquo; above and Gemini will break your script and synced captions into 12 reference-locked 9:16 shots.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeChat.scenes.map((sc, idx) => (
                    <div
                      key={sc.id}
                      onClick={() => {
                        setSelectedSceneIdx(idx);
                        setStageMode(activeRenderMode === "procedural-3d" ? "sandbox-3d" : "storyboard");
                      }}
                      className={`flex gap-4 rounded-[12px] border bg-[var(--surface)] p-3.5 transition-colors ${
                        selectedSceneIdx === idx
                          ? "border-white/35"
                          : "border-[var(--border)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {/* 9:16 Scene Thumbnail */}
                      <div className="relative aspect-[9/16] w-[96px] shrink-0 overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--bg)]">
                        {sc.imageDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sc.imageDataUrl}
                            alt={sc.title}
                            className="h-full w-full object-cover"
                          />
                        ) : activeRenderMode === "procedural-3d" ? (
                          <div className="flex h-full flex-col items-center justify-center gap-1 bg-gradient-to-b from-white/[0.06] to-transparent px-2 text-center">
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              3D READY
                            </span>
                            <span className="text-[10px] leading-tight text-[var(--muted)]">
                              {(sc.sceneTemplate || "spotlight-reveal").replace("-", " ")}
                            </span>
                          </div>
                        ) : (
                          <div className="flex h-full items-center justify-center px-2 text-center text-[11px] text-[var(--muted)]">
                            {sc.status === "generating" ? "Rendering..." : `Shot ${idx + 1}`}
                          </div>
                        )}
                      </div>

                      {/* Scene Editor Fields */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="tabular-nums text-[12px] font-semibold text-[var(--muted)]">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span className="text-[14px] font-medium text-[var(--ink)]">
                              {sc.title}
                            </span>
                            <span className="tabular-nums text-[11px] text-[var(--muted)]">
                              {(sc.startF / 30).toFixed(1)}s–{(sc.endF / 30).toFixed(1)}s
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(sc.visualPrompt);
                                showToast(`Copied Scene ${idx + 1} prompt.`);
                              }}
                              className="studio-btn rounded-[8px] border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
                            >
                              Copy prompt
                            </button>
                            <label className="studio-btn cursor-pointer rounded-[8px] border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--surface-hover)]">
                              Upload frame
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (ev) => {
                                  const f = ev.target.files?.[0];
                                  if (!f) return;
                                  try {
                                    const url = await compressImageFile(f, 1280);
                                    const next = [...activeChat.scenes];
                                    next[idx] = {
                                      ...next[idx],
                                      imageDataUrl: url,
                                      status: "ready",
                                      error: undefined,
                                    };
                                    updateActiveChat({ scenes: next });
                                    setStageMode("storyboard");
                                    setSelectedSceneIdx(idx);
                                    showToast(`Uploaded frame for Scene ${idx + 1}.`);
                                  } catch {}
                                  ev.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              disabled={sc.status === "generating" || generatingAllScenes}
                              onClick={() =>
                                generateSingleScene(
                                  idx,
                                  activeChat.scenes,
                                  idx === 0 ? undefined : activeChat.scenes[0]?.imageDataUrl
                                )
                              }
                              className="studio-btn inline-flex items-center gap-1 rounded-[8px] border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                            >
                              <RefreshCw className="h-3 w-3" />
                              {sc.status === "generating"
                                ? "Generating..."
                                : sc.imageDataUrl
                                  ? "Regenerate"
                                  : "Generate"}
                            </button>
                          </div>
                        </div>

                        {sc.narrationBeat && (
                          <div className="text-[12px] text-[var(--muted)]">
                            &ldquo;{sc.narrationBeat}&rdquo;
                          </div>
                        )}

                        <textarea
                          rows={2}
                          value={sc.visualPrompt}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = [...activeChat.scenes];
                            next[idx] = { ...next[idx], visualPrompt: e.target.value };
                            updateActiveChat({ scenes: next });
                          }}
                          className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--border-strong)]"
                        />

                        <div
                          className="flex flex-wrap items-center gap-2 text-[11px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            value={sc.cameraMove}
                            onChange={(e) => {
                              const next = [...activeChat.scenes];
                              next[idx] = { ...next[idx], cameraMove: e.target.value as CameraMoveId };
                              updateActiveChat({ scenes: next });
                            }}
                            className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
                          >
                            <option value="push-in">Push-in</option>
                            <option value="pull-out">Pull-out</option>
                            <option value="pan-left">Pan left</option>
                            <option value="pan-right">Pan right</option>
                            <option value="drift-up">Drift up</option>
                            <option value="subtle-float">Subtle float</option>
                          </select>

                          <select
                            value={sc.atmosphere}
                            onChange={(e) => {
                              const next = [...activeChat.scenes];
                              next[idx] = { ...next[idx], atmosphere: e.target.value as AtmosphereId };
                              updateActiveChat({ scenes: next });
                            }}
                            className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
                          >
                            <option value="warm-dust">Warm dust motes</option>
                            <option value="gold-sparkles">Gold sparkles</option>
                            <option value="night-stars">Night stars</option>
                            <option value="soft-vignette">Clean vignette</option>
                            <option value="none">No particles</option>
                          </select>

                          {activeRenderMode === "procedural-3d" && (
                            <>
                              <select
                                value={sc.sceneTemplate || "spotlight-reveal"}
                                onChange={(e) => {
                                  const next = [...activeChat.scenes];
                                  next[idx] = { ...next[idx], sceneTemplate: e.target.value as SceneTemplate3D };
                                  updateActiveChat({ scenes: next });
                                }}
                                className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
                              >
                                <option value="desk-crisis">3D Set: Desk Crisis</option>
                                <option value="corridor-rush">3D Set: Corridor Rush</option>
                                <option value="spotlight-reveal">3D Set: Spotlight Reveal</option>
                                <option value="celebration-dance">3D Set: Celebration Dance</option>
                                <option value="night-city">3D Set: Night Skyline</option>
                                <option value="hero-prop">3D Set: Hero Prop</option>
                              </select>
                              <select
                                value={sc.characterAction || "talking"}
                                onChange={(e) => {
                                  const next = [...activeChat.scenes];
                                  next[idx] = { ...next[idx], characterAction: e.target.value as CharacterAction3D };
                                  updateActiveChat({ scenes: next });
                                }}
                                className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
                              >
                                <option value="working">Action: Working</option>
                                <option value="walking">Action: Walking</option>
                                <option value="surprised">Action: Surprised</option>
                                <option value="celebrating">Action: Celebrating / Dance</option>
                                <option value="talking">Action: Talking</option>
                                <option value="waving">Action: Waving</option>
                              </select>
                              <select
                                value={sc.propType || "none"}
                                onChange={(e) => {
                                  const next = [...activeChat.scenes];
                                  next[idx] = { ...next[idx], propType: e.target.value as PropType3D };
                                  updateActiveChat({ scenes: next });
                                }}
                                className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
                              >
                                <option value="laptop">Prop: Laptop</option>
                                <option value="phone-qr">Prop: Phone / QR</option>
                                <option value="crown">Prop: Golden Crown</option>
                                <option value="chart">Prop: Growth Chart</option>
                                <option value="trophy">Prop: Trophy</option>
                                <option value="none">Prop: None</option>
                              </select>
                            </>
                          )}

                          <input
                            value={sc.blackoutHeadline || ""}
                            onChange={(e) => {
                              const next = [...activeChat.scenes];
                              next[idx] = { ...next[idx], blackoutHeadline: e.target.value };
                              updateActiveChat({ scenes: next });
                            }}
                            placeholder="Optional blackout title hit..."
                            className="min-w-[180px] flex-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)] outline-none placeholder:text-[var(--subtle)]"
                          />
                        </div>

                        {sc.error && (
                          <div className="text-[12px] text-[var(--danger)]">{sc.error}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: LOCAL LAPTOP RENDER QUEUE WITH IN-BROWSER MP4 PLAYER */}
        {tab === "queue" && (
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-[780px] space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--ink)]">
                    Local render queue
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                    Renders your generated scenes + AI Studio voiceover + custom score into 1080×1920 Full HD &amp; WhatsApp MP4s on your laptop ($0).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshJobs}
                  className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] px-3 py-1.5 text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>

              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 text-[13px]">
                <div className="mb-1.5 font-medium text-[var(--ink)]">Laptop worker command</div>
                <code className="block rounded-[8px] bg-[var(--bg)] px-3 py-2 font-mono text-[12px] text-[var(--ink)]">
                  cd c:\Users\user\viral-video-animation\studio-web &amp;&amp; npm.cmd run worker
                </code>
              </div>

              {jobs.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[var(--muted)]">
                  No render jobs yet. Generate your scenes and click &ldquo;Queue local render&rdquo;.
                </div>
              ) : (
                <div className="space-y-4">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <span className="truncate text-[14px] font-medium text-[var(--ink)]">
                              {job.title}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                job.status === "done"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : job.status === "rendering"
                                    ? "bg-amber-500/15 text-amber-300"
                                    : job.status === "failed"
                                      ? "bg-red-500/15 text-red-400"
                                      : "bg-white/10 text-[var(--ink)]"
                              }`}
                            >
                              {job.status}
                            </span>
                          </div>
                          <div className="mt-1 tabular-nums text-[12px] text-[var(--muted)]">
                            {job.projectName} · {job.renderMode === "procedural-3d" ? "Procedural 3D (Remotion)" : "AI Frames"} · {job.scenes?.length || 0} scenes · {job.voice} ({job.durationSec}s) · {job.musicMood || "warm-piano"}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadJobJson(job)}
                            className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] px-2.5 py-1.5 text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Job JSON
                          </button>
                          {job.status === "done" && (
                            <>
                              <a
                                href={`/api/renders/${job.id}/${job.id}_1080p.mp4`}
                                download={`${job.id}_1080p.mp4`}
                                className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3 py-1.5 text-[12px] font-medium text-[var(--accent-ink)]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                1080p HD
                              </a>
                              <a
                                href={`/api/renders/${job.id}/${job.id}_whatsapp.mp4`}
                                download={`${job.id}_whatsapp.mp4`}
                                className="studio-btn inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-3 py-1.5 text-[12px] text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                WhatsApp
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      {job.status === "done" && (
                        <div className="grid gap-3 pt-1 md:grid-cols-2">
                          <video
                            controls
                            src={`/api/renders/${job.id}/${job.id}_whatsapp.mp4`}
                            className="max-h-[340px] w-full rounded-[10px] border border-[var(--border)] bg-black"
                          />
                          {job.contactSheetPath && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/renders/${job.id}/contact_sheet.jpg`}
                              alt="Scene contact sheet"
                              className="max-h-[340px] w-full rounded-[10px] border border-[var(--border)] object-contain bg-[var(--bg)]"
                            />
                          )}
                        </div>
                      )}

                      {job.error && (
                        <div className="text-[12px] text-[var(--danger)]">{job.error}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* RIGHT STAGE & MULTI-REFERENCE VAULT                               */}
      {/* ================================================================= */}
      <aside className="flex w-[364px] shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]">
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* Mode Switcher: Live Storyboard Player vs. 3D Material Sandbox */}
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[var(--ink)]">Stage preview</span>
            <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setStageMode("storyboard")}
                className={`studio-btn rounded-[6px] px-2 py-1 ${
                  stageMode === "storyboard"
                    ? "bg-[var(--surface-hover)] font-medium text-[var(--ink)]"
                    : "text-[var(--muted)]"
                }`}
              >
                Storyboard
              </button>
              <button
                type="button"
                onClick={() => setStageMode("sandbox-3d")}
                className={`studio-btn rounded-[6px] px-2 py-1 ${
                  stageMode === "sandbox-3d"
                    ? "bg-[var(--surface-hover)] font-medium text-[var(--ink)]"
                    : "text-[var(--muted)]"
                }`}
              >
                3D room
              </button>
            </div>
          </div>

          {stageMode === "storyboard" ? (
            <StoryboardStage
              brand={activeBrand}
              scenes={activeChat?.scenes || []}
              captions={activeChat?.captions || []}
              captionTheme={activeChat?.captionTheme || "editorial-serif"}
              audioDataUrl={activeChat?.audioDataUrl}
              durationSec={activeChat?.audioDurationSec || estSec || 45}
              endCardHeadline={activeChat?.endCardHeadline || activeBrand.name}
              endCardSubline={activeChat?.endCardSubline || activeBrand.tagline}
              endCardCta={activeChat?.endCardCta || activeBrand.cta}
              selectedSceneIndex={selectedSceneIdx}
            />
          ) : (
            <LiveStage3D
              brand={activeBrand}
              styleId={activeChat?.styleId || "cartoon-3d-cel"}
              lightingId={activeChat?.lightingId || "night-lamp"}
              captionTheme={activeChat?.captionTheme || "baked-minimal"}
              wallTexture={wallTexture}
              floorTexture={floorTexture}
              accentTexture={accentTexture}
              activeScene={
                typeof selectedSceneIdx === "number"
                  ? activeChat?.scenes?.[selectedSceneIdx]
                  : activeChat?.scenes?.[0]
              }
              sampleCaption={activeChat?.captions[0]}
            />
          )}

          {/* MULTI-REFERENCE CREATIVE VAULT */}
          <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--ink)]">
                Visual references ({activeRefs.length} active)
              </span>
              <button
                type="button"
                onClick={() => multiRefInputRef.current?.click()}
                className="studio-btn inline-flex items-center gap-1 text-[12px] text-[var(--ink)] hover:opacity-80"
              >
                <Upload className="h-3.5 w-3.5" />
                Add images
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--muted)]">Tag new upload as:</span>
              <select
                value={uploadRole}
                onChange={(e) => setUploadRole(e.target.value as ReferenceRole)}
                className="flex-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--ink)] outline-none"
              >
                {REFERENCE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {visualRefs.length === 0 ? (
              <button
                type="button"
                onClick={() => multiRefInputRef.current?.click()}
                className="studio-btn flex w-full flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] px-3 py-4 text-center hover:bg-[var(--surface-raised)]"
              >
                <ImagePlus className="mb-1.5 h-4 w-4 text-[var(--muted)]" />
                <span className="text-[12px] font-medium text-[var(--ink)]">
                  Upload style, character, or set sheets
                </span>
                <span className="mt-0.5 text-[11px] text-[var(--muted)]">
                  Select multiple images — every scene inherits them
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {visualRefs.map((ref) => {
                  const active = (activeChat?.selectedRefIds || []).includes(ref.id);
                  return (
                    <div
                      key={ref.id}
                      onClick={() => toggleRefSelection(ref.id)}
                      className={`group relative cursor-pointer overflow-hidden rounded-[10px] border bg-[var(--bg)] transition-colors ${
                        active
                          ? "border-white/55"
                          : "border-[var(--border)] opacity-65 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ref.imageUrl}
                        alt={ref.name}
                        className="h-20 w-full object-cover"
                      />
                      <div className="flex items-center justify-between px-2 py-1.5">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-medium text-[var(--ink)]">
                            {ref.name}
                          </div>
                          <div className="text-[10px] text-[var(--muted)]">
                            {REFERENCE_ROLES.find((x) => x.id === ref.role)?.label}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteRef(ref.id);
                          }}
                          className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                          title="Remove reference"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      {active && (
                        <div className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-black">
                          <Check className="h-2.5 w-2.5" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shared Visual Style Presets */}
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--ink)]">Visual style</span>
              <span className="text-[11px] text-[var(--muted)]">Shared across projects</span>
            </div>
            <div className="space-y-1">
              {SHARED_STYLE_PRESETS.map((s) => {
                const selected = s.id === activeChat?.styleId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      updateActiveChat({
                        styleId: s.id as StyleLaneId,
                        captionTheme: s.captionTheme,
                      })
                    }
                    className={`studio-btn flex w-full items-center justify-between rounded-[9px] border px-3 py-2 text-left ${
                      selected
                        ? "border-[var(--border-strong)] bg-[var(--surface-hover)]"
                        : "border-transparent hover:bg-[var(--surface-raised)]"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-[13px] font-medium text-[var(--ink)]">{s.name}</div>
                      <div className="truncate text-[11px] text-[var(--muted)]">{s.summary}</div>
                    </div>
                    {selected && <Check className="h-4 w-4 shrink-0 text-[var(--ink)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lighting & Caption Controls */}
          <div className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">
                Lighting
              </label>
              <select
                value={activeChat?.lightingId || "night-lamp"}
                onChange={(e) =>
                  updateActiveChat({ lightingId: e.target.value as LightingMoodId })
                }
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] outline-none"
              >
                {LIGHTING_MOODS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">
                Captions
              </label>
              <select
                value={activeChat?.captionTheme || "editorial-serif"}
                onChange={(e) =>
                  updateActiveChat({ captionTheme: e.target.value as CaptionThemeId })
                }
                className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] outline-none"
              >
                <option value="editorial-serif">Editorial serif</option>
                <option value="baked-minimal">Baked minimal</option>
                <option value="bold-tiktok">Bold TikTok</option>
                <option value="clean-capcut">Clean for CapCut</option>
              </select>
            </div>
          </div>

          {ytReferences.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
              <div className="text-[12px] font-medium text-[var(--muted)]">YouTube studies</div>
              {ytReferences.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() =>
                    updateActiveChat({
                      styleId: r.analysis.recommendedStyle,
                      lightingId: r.analysis.recommendedLighting,
                    })
                  }
                  className="studio-btn block w-full truncate rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:border-[var(--border-strong)]"
                >
                  {r.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Single primary CTA */}
        <div className="border-t border-[var(--border)] p-4">
          <button
            type="button"
            disabled={queueing || !activeChat?.script.trim()}
            onClick={handleQueueRender}
            className="studio-btn flex w-full items-center justify-center gap-2 rounded-[11px] bg-[var(--accent)] px-4 py-2.5 text-[13px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
          >
            <Film className="h-4 w-4" />
            {queueing
              ? "Queueing render..."
              : readySceneCount > 0
                ? `Queue local render (${readySceneCount} scenes)`
                : "Queue local render"}
          </button>
        </div>
      </aside>
    </div>
  );
};
