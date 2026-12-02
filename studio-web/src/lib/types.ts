export type StyleLaneId =
  | "cartoon-3d-cel"
  | "claymation-miniature"
  | "graphic-novel"
  | "soft-warm-3d"
  | "luxury-keynote"
  | "paper-cutout";

export type RenderModeId = "ai-frames" | "procedural-3d";

export type SceneTemplate3D =
  | "desk-crisis"
  | "corridor-rush"
  | "spotlight-reveal"
  | "celebration-dance"
  | "night-city"
  | "hero-prop";

export type CharacterAction3D =
  | "working"
  | "walking"
  | "surprised"
  | "celebrating"
  | "talking"
  | "waving";

export type PropType3D = "laptop" | "phone-qr" | "trophy" | "crown" | "chart" | "none";

export type LightingMoodId =
  | "night-lamp"
  | "golden-hour"
  | "festive-twilight"
  | "clean-studio"
  | "cold-review";

export type CaptionThemeId = "baked-minimal" | "clean-capcut" | "bold-tiktok" | "editorial-serif";

export type VoiceName = "Orus" | "Charon" | "Fenrir" | "Kore" | "Puck";

export type ReferenceRole = "style-texture" | "character" | "set-lighting" | "prop-brand";

export type CameraMoveId =
  | "push-in"
  | "pull-out"
  | "pan-left"
  | "pan-right"
  | "drift-up"
  | "subtle-float";

export type AtmosphereId = "warm-dust" | "gold-sparkles" | "night-stars" | "soft-vignette" | "none";

export type MusicMoodId =
  | "warm-piano"
  | "afro-lounge"
  | "cinematic-tension"
  | "upbeat-story"
  | "none";

export interface BrandBrain {
  id: string;
  name: string;
  tagline: string;
  market: string;
  palette: {
    primary: string;
    accent: string;
    paper: string;
  };
  cta: string;
  defaultVoice: VoiceName;
  defaultStyle: StyleLaneId;
  defaultLighting: LightingMoodId;
  rules: string[];
  forbidden: string[];
}

export interface TextureSwatch {
  id: string;
  name: string;
  category: "wall" | "floor" | "accent" | "custom";
  kind: "procedural" | "uploaded";
  color: string;
  secondaryColor?: string;
  pattern?:
    | "stucco"
    | "navy-panel"
    | "wood-plank"
    | "travertine"
    | "halftone"
    | "concrete"
    | "gold-brush"
    | "paper-grain";
  imageUrl?: string;
  notes?: string;
}

/** Multi-reference creative sheet (Style/Texture, Character, Set/Lighting, Prop) */
export interface VisualReference {
  id: string;
  name: string;
  role: ReferenceRole;
  imageUrl: string;
  notes?: string;
  projectId: string | "shared";
  createdAt: string;
}

export interface StylePreset {
  id: StyleLaneId;
  name: string;
  summary: string;
  promptDirective: string;
  inkStrength: number;
  celSoftness: number;
  saturation: number;
  roughness: number;
  defaultWallId: string;
  defaultFloorId: string;
  defaultAccentId: string;
  captionTheme: CaptionThemeId;
  sampleBg: string;
  sampleInk: string;
  sampleAccent: string;
}

export interface ReferenceItem {
  id: string;
  kind: "youtube" | "image";
  title: string;
  url: string;
  analysis: {
    pacing: string;
    lighting: string;
    palette: string[];
    textures: string;
    hookFormula: string;
    recommendedStyle: StyleLaneId;
    recommendedLighting: LightingMoodId;
  };
  createdAt: string;
}

export interface CaptionChunk {
  startF: number;
  endF: number;
  text: string;
  accent?: string;
}

export interface StoryboardScene {
  id: string;
  index: number;
  startF: number;
  endF: number;
  title: string;
  narrationBeat: string;
  visualPrompt: string;
  cameraMove: CameraMoveId;
  atmosphere: AtmosphereId;
  transition: "cut" | "crossfade" | "blackout";
  blackoutHeadline?: string;
  sceneTemplate?: SceneTemplate3D;
  characterAction?: CharacterAction3D;
  propType?: PropType3D;
  imageDataUrl?: string;
  imageFile?: string;
  status: "planned" | "generating" | "ready" | "error";
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  extractedScript?: string;
  referenceUrl?: string;
}

export interface ProjectChat {
  id: string;
  projectId: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
  script: string;
  voice: VoiceName;
  voiceStylePrompt: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  captions: CaptionChunk[];
  scenes: StoryboardScene[];
  selectedRefIds: string[];
  musicMood: MusicMoodId;
  endCardHeadline: string;
  endCardSubline: string;
  endCardCta: string;
  renderMode?: RenderModeId;
  styleId: StyleLaneId;
  lightingId: LightingMoodId;
  captionTheme: CaptionThemeId;
  wallTextureId: string;
  floorTextureId: string;
  accentTextureId: string;
}

export interface RenderJob {
  id: string;
  projectId: string;
  projectName: string;
  chatId: string;
  title: string;
  status: "queued" | "rendering" | "done" | "failed";
  createdAt: string;
  updatedAt: string;
  fps: number;
  totalFrames: number;
  durationSec: number;
  renderMode?: RenderModeId;
  styleId: StyleLaneId;
  lightingId: LightingMoodId;
  captionTheme: CaptionThemeId;
  musicMood: MusicMoodId;
  brandPalette: {
    primary: string;
    accent: string;
    paper: string;
  };
  endCardHeadline: string;
  endCardSubline: string;
  endCardCta: string;
  voice: VoiceName;
  script: string;
  captions: CaptionChunk[];
  scenes: Array<Omit<StoryboardScene, "imageDataUrl"> & { imageFile?: string }>;
  wallTexture?: TextureSwatch;
  floorTexture?: TextureSwatch;
  accentTexture?: TextureSwatch;
  outputFullHdPath?: string;
  outputWhatsappPath?: string;
  contactSheetPath?: string;
  error?: string;
}
