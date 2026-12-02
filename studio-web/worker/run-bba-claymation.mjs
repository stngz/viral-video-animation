/**
 * Generates all 12 reference-consistent Claymation Miniature 9:16 scenes for Nathaniel's
 * queued Best Buddies Academy ("Father, Mother, Daughter, and Son Dance") job,
 * saves the complete upgraded job folder under studio-web/data/jobs/job_bba_claymation_dance/,
 * and builds a 4x3 visual QA contact sheet before final Remotion Full HD rendering.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = "C:/Users/user/viral-video-animation";
const envText = fs.readFileSync(path.join(rootDir, ".env"), "utf8");
const API_KEY = envText
  .match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/m)[1]
  .replace(/^["']|["']$/g, "")
  .trim();

const oldJobPath = path.join(rootDir, "studio-web/data/jobs/job_1796167229629.json");
const oldWavPath = path.join(rootDir, "studio-web/data/jobs/job_1796167229629.wav");
const refSheetPath = path.join(rootDir, "studio-web/data/jobs/job_1796167229629_wall.jpg");

const oldJob = JSON.parse(fs.readFileSync(oldJobPath, "utf8"));
const refB64 = fs.readFileSync(refSheetPath).toString("base64");

const jobId = "job_bba_claymation_dance";
const jobDir = path.join(rootDir, "studio-web/data/jobs", jobId);
const scenesDir = path.join(jobDir, "scenes");
fs.mkdirSync(scenesDir, { recursive: true });
fs.copyFileSync(oldWavPath, path.join(jobDir, "voice.wav"));

const durationSec = oldJob.durationSec || 64.37;
const totalFrames = Math.round((durationSec + 2.5) * 30); // ~2006 frames (66.9s with clean end-card hold)

const CLAY_STYLE_LOCK = `Handcrafted stop-motion claymation miniature diorama film still matching the exact reference sheet: tactile matte polymer clay textures with subtle thumbprint indentations, chunky hand-sculpted wooden furniture, cozy warm glowing bedside lamp light against deep twilight shadows, shallow miniature macro depth-of-field. Keep the EXACT clay boy character from the reference sheet (adorable 6-year-old Zambian boy with warm medium-brown matte clay skin, messy dark charcoal sculpted clay hair, big expressive brown eyes, rosy cheeks, rounded cute proportions) and his loving Zambian mother in the exact same handcrafted claymation style (warm cocoa-brown matte clay skin, neat braided updo sculpted in clay, kind expressive eyes). Full-bleed vertical 9:16 single cinematic frame ONLY — NO split panels, NO collage grid, NO white borders, NO text, NO watermarks.`;

const SCENES = [
  {
    index: 1,
    startF: 0,
    endF: 177,
    title: "Dawn departure before sunrise",
    narrationBeat: "Every morning starts the same. Before the sun rises over Lusaka, Mom is out the door...",
    cameraMove: "push-in",
    atmosphere: "warm-dust",
    transition: "cut",
    blackoutHeadline: "",
    visualPrompt:
      "Pre-dawn cozy miniature claymation bedroom matching the reference set. A warm bedside table lamp casts golden glow across textured plaster walls and chunky wooden nightstand with a clay alarm clock showing 5:30. The adorable clay boy in light blue pajamas sleeps peacefully tucked under a quilted blanket while his Zambian clay mother in a smart navy work coat gently leans over to kiss his forehead before leaving for work, deep indigo dawn sky outside the wooden window.",
  },
  {
    index: 2,
    startF: 177,
    endF: 282,
    title: "Working tirelessly at the desk",
    narrationBeat: "Working tirelessly to give him the very best.",
    cameraMove: "pan-right",
    atmosphere: "warm-dust",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Intimate miniature claymation office desk bathed in warm desk-lamp glow. The Zambian clay mother in her navy blazer types intently on a chunky hand-sculpted miniature clay laptop beside stacked clay folders and a ceramic mug. Beside her laptop stands a small framed wooden photo of her smiling clay son. Rich tactile clay finish, warm amber key light, soft bokeh office window behind her.",
  },
  {
    index: 3,
    startF: 282,
    endF: 407,
    title: "Home from school with his build",
    narrationBeat: "When he returns from school, eager to share what he built...",
    cameraMove: "push-in",
    atmosphere: "warm-dust",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Warm late-afternoon claymation living room doorway. The exact adorable Zambian clay boy from the reference sheet (wearing a neat dark navy-and-white school uniform shirt and tiny backpack) bursts happily through the wooden door with a huge proud smile, holding up a colorful miniature handmade clay STEM robot / wooden craft project with both hands, eager to show it off.",
  },
  {
    index: 4,
    startF: 407,
    endF: 490,
    title: "Asleep from pure exhaustion",
    narrationBeat: "...she is already asleep from pure exhaustion.",
    cameraMove: "pull-out",
    atmosphere: "soft-vignette",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Tender emotional claymation scene in a dimly lamp-lit cozy miniature living room. The Zambian clay mother has fallen fast asleep sitting on a plush textured clay sofa, head resting softly on a cushion, open miniature laptop and papers resting beside her. In the foreground, the clay boy gently lowers his handmade STEM project, looking at his exhausted mother with soft quiet empathy and love.",
  },
  {
    index: 5,
    startF: 490,
    endF: 596,
    title: "Monday. Tuesday. Wednesday.",
    narrationBeat: "Monday. Tuesday. Wednesday.",
    cameraMove: "subtle-float",
    atmosphere: "warm-dust",
    transition: "cut",
    blackoutHeadline: "",
    visualPrompt:
      "Tactile macro miniature claymation close-up of the chunky carved wooden bedside nightstand from the reference set, illuminated by the glowing warm fabric bedside lamp. A charming sculpted clay alarm clock sits next to the boy's little handmade STEM craft project and a closed clay storybook, warm plaster wall behind with soft golden shadows, evoking quiet passing weekdays. Zero legible text.",
  },
  {
    index: 6,
    startF: 596,
    endF: 685,
    title: "Waiting quietly for his turn",
    narrationBeat: "He never complains. He just waits for his turn.",
    cameraMove: "push-in",
    atmosphere: "night-stars",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Poignant claymation close-up of the exact clay boy in his light blue pajamas sitting on the wooden bedroom window sill at night, chin resting gently on his hands as he gazes up at a dreamy starry deep-navy sky outside the wooden window frame, warm golden bedside lamp glowing softly behind him in the room. Gentle hopeful expression, shallow miniature depth of field.",
  },
  {
    index: 7,
    startF: 685,
    endF: 789,
    title: "Evening drive home",
    narrationBeat: "Then, on the evening drive home, she looks up.",
    cameraMove: "pan-left",
    atmosphere: "warm-dust",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Cozy claymation miniature interior of a car at dusk. The Zambian clay mother sits at the chunky sculpted clay steering wheel in her work blazer, warm golden streetlight and twilight glow reflecting softly across her face as she looks upward through the windshield with sudden bright realization and wonder. Soft bokeh golden city lights outside.",
  },
  {
    index: 8,
    startF: 789,
    endF: 1032,
    title: "A warm festive banner lights the dusk",
    narrationBeat: "A warm banner catches the light: Best Buddies Academy presents the Father, Mother, Daughter, and Son Dance.",
    cameraMove: "drift-up",
    atmosphere: "gold-sparkles",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Magical claymation twilight miniature street scene in Lusaka framed by sculpted jacaranda trees and warm glowing fairy string lights. Suspended between two warm timber posts is a grand arched navy-and-gold festive decorative banner adorned with sculpted golden crowns, tiny stars, and joyful golden silhouettes of parents dancing hand-in-hand with their children, bathed in radiant golden spotlight glow. Zero garbled text.",
  },
  {
    index: 9,
    startF: 1032,
    endF: 1199,
    title: "Work can wait. Childhood cannot.",
    narrationBeat: "In an instant, it hits her. Work can wait. This childhood cannot.",
    cameraMove: "push-in",
    atmosphere: "warm-dust",
    transition: "blackout",
    blackoutHeadline: "WORK CAN WAIT.",
    visualPrompt:
      "Emotional heartwarming claymation medium close-up at home. The Zambian clay mother smiles warmly with joyful resolve as both of her sculpted clay hands gently close the lid of her miniature laptop on the wooden desk, pushing it aside. Warm golden lamp light floods her face, transforming the room from tired stress into warmth and purpose.",
  },
  {
    index: 10,
    startF: 1199,
    endF: 1333,
    title: "Laptops give way to golden crowns",
    narrationBeat: "That weekend, laptops give way to golden crowns.",
    cameraMove: "pull-out",
    atmosphere: "gold-sparkles",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Luminous macro claymation still life on a warm wooden dressing table lit by soft golden fairy lights. Two handcrafted gleaming matte-gold sculpted clay miniature crowns (one larger for Mom, one smaller for her son) rest proudly beside a tiny navy bow tie and polished miniature black-and-gold dancing shoes, with soft golden bokeh sparkles drifting in the background.",
  },
  {
    index: 11,
    startF: 1333,
    endF: 1578,
    title: "Dancing on polished travertine floors",
    narrationBeat: "Work shoes turn into dancing shoes on polished travertine floors. Because the memories that shape our children are not made at the desk.",
    cameraMove: "pan-right",
    atmosphere: "gold-sparkles",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Radiant, joyful claymation miniature ballroom celebration! On warm gleaming cream travertine tiled floors beneath golden chandeliers and twinkling string lights, the Zambian clay mother (wearing an elegant deep-navy evening gown and golden clay crown) twirls hand-in-hand with the exact smiling clay boy (wearing a crisp miniature tuxedo with gold bow tie and matching golden crown). Warm bokeh of other happy clay parents and children dancing joyfully behind them.",
  },
  {
    index: 12,
    startF: 1578,
    endF: totalFrames,
    title: "Made together — unforgettable evening",
    narrationBeat: "They are made together. Join us for an unforgettable evening.",
    cameraMove: "push-in",
    atmosphere: "gold-sparkles",
    transition: "crossfade",
    blackoutHeadline: "",
    visualPrompt:
      "Heart-melting claymation finale portrait in the golden-lit ballroom. The Zambian clay mother kneels down to hug her laughing clay son tightly cheek-to-cheek, both wearing their sculpted golden crowns, beaming with pure joy under a warm shower of soft golden fairy lights and starry glow. Cozy, deeply emotional, timeless family portrait composition with clean space in the lower third.",
  },
];

async function generateSceneImage(sc, anchorB64) {
  const parts = [
    {
      text: "PRIMARY STYLE & CHARACTER REFERENCE SHEET: Strictly preserve this exact matte polymer clay texture with thumbprint finish, warm lamp-lit miniature diorama look, and exact clay boy character proportions/face/hair. Render ONE single full-bleed 9:16 vertical scene (never copy the 4-panel grid layout or labels).",
    },
    { inlineData: { mimeType: "image/jpeg", data: refB64 } },
  ];

  if (anchorB64 && sc.index > 1) {
    parts.push({
      text: "CONTINUITY ANCHOR FROM SCENE 1 OF THIS FILM: Keep the exact same clay boy, clay mother, clay texture scale, and cozy miniature lighting continuity.",
    });
    parts.push({ inlineData: { mimeType: "image/png", data: anchorB64 } });
  }

  parts.push({
    text: `${CLAY_STYLE_LOCK}\n\nSCENE ${sc.index} OF 12 — "${sc.title}":\n${sc.visualPrompt}`,
  });

  const models = ["gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-3-pro-image"];
  let lastErr = "";
  for (const m of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(API_KEY)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: "9:16" },
        },
      }),
    });
    if (!res.ok) {
      lastErr = `${m} (${res.status}): ${(await res.text()).slice(0, 240)}`;
      console.warn(`  Retry after ${lastErr}`);
      continue;
    }
    const json = await res.json();
    const imgPart = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (imgPart) {
      return {
        model: m,
        mime: imgPart.inlineData.mimeType || "image/png",
        b64: imgPart.inlineData.data,
      };
    }
    lastErr = `${m}: returned no image part`;
  }
  throw new Error(`Failed scene ${sc.index}: ${lastErr}`);
}

let anchorB64 = null;
const savedScenes = [];

for (const sc of SCENES) {
  const fname = `scene_${String(sc.index).padStart(2, "0")}.png`;
  const outPath = path.join(scenesDir, fname);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 20000) {
    console.log(`[cached] Scene ${sc.index}/12: ${sc.title}`);
    if (sc.index === 1) anchorB64 = fs.readFileSync(outPath).toString("base64");
    savedScenes.push({ ...sc, imageFile: fname, status: "ready" });
    continue;
  }

  console.log(`Generating Scene ${sc.index}/12: ${sc.title}...`);
  const t0 = Date.now();
  const img = await generateSceneImage(sc, anchorB64);
  const buf = Buffer.from(img.b64, "base64");
  fs.writeFileSync(outPath, buf);
  if (sc.index === 1) anchorB64 = img.b64;
  console.log(
    `  Saved ${fname} (${(buf.length / 1024).toFixed(0)} KB, ${img.model}, ${((Date.now() - t0) / 1000).toFixed(1)}s)`
  );
  savedScenes.push({ ...sc, imageFile: fname, status: "ready" });
}

// Write complete render-ready job.json
const newJob = {
  id: jobId,
  projectId: "bba",
  projectName: "Best Buddies Academy",
  chatId: oldJob.chatId,
  title: "Father, Mother, Daughter & Son Dance (Claymation)",
  status: "queued",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  fps: 30,
  totalFrames,
  durationSec,
  styleId: "claymation-miniature",
  lightingId: "night-lamp",
  captionTheme: "editorial-serif",
  musicMood: "warm-piano",
  brandPalette: { primary: "#13233A", accent: "#C9A55C", paper: "#FFF8EC" },
  endCardHeadline: "Memories Made Together",
  endCardSubline: "Father, Mother, Daughter & Son Dance · Best Buddies Academy, Lusaka",
  endCardCta: "WhatsApp +260 765 657 790",
  voice: oldJob.voice || "Kore",
  script: oldJob.script,
  captions: oldJob.captions,
  scenes: savedScenes,
};
fs.writeFileSync(path.join(jobDir, "job.json"), JSON.stringify(newJob, null, 2));

// Build 4x3 visual QA contact sheet of all 12 claymation scenes
const listPath = path.join(jobDir, "sheet_list.txt");
fs.writeFileSync(
  listPath,
  savedScenes
    .map((s) => `file '${path.join(scenesDir, s.imageFile).replace(/\\/g, "/")}'`)
    .join("\n")
);
const previewSheet = path.join(jobDir, "scenes_preview_sheet.jpg");
execSync(
  `ffmpeg -y -f concat -safe 0 -i "${listPath}" -vf "scale=270:480,tile=4x3:padding=6:color=#0e1420" -frames:v 1 -q:v 3 "${previewSheet}"`,
  { stdio: "pipe" }
);
console.log("\nALL 12 CLAYMATION SCENES GENERATED! Preview sheet:", previewSheet);
