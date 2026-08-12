/**
 * Stage 3: Multi-template composition generator
 *
 * Reads:
 *   - scripts/<concept>.md          (frontmatter with template + slots)
 *   - out/<concept>/timings.json    (durations + word-level timings from Stage 2)
 *   - out/<concept>/assets.json     (per-scene asset manifest from Stage 2.5)
 *   - templates/<template>/composition.template.html
 *   - templates/<template>/schema.ts (zod validation)
 *
 * Writes:
 *   - out/<concept>/index.html, styles.css, hyperframes.json, package.json,
 *     meta.json, lottie-init.js, karaoke-captions.js
 *
 * Two template families coexist:
 *   - LEGACY (seen-vs-unseen, argument-card, old figure-spotlight)
 *     Text-block driven. Compose injects per-scene slot strings.
 *   - IMAGE-LED (claim-card, mechanism, new figure-spotlight)
 *     Each scene has one full-bleed visual + a continuous caption strip
 *     (word-by-word karaoke if timings.words[] is populated, else sentence
 *     fallback).
 *
 * The decision is made by inspecting the template's composition file for the
 * `{{S1_VISUAL_HTML}}` slot — present means image-led mode.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import type { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

interface Timings {
  total: number;
  scenes: Record<string, { start: number; duration: number; title: string }>;
  words?: Array<{ word: string; start: number; end: number }>;
}

interface Scene {
  id: string;
  title: string;
  text: string;
  start: number;
  duration: number;
}

interface AssetEntry {
  scene: string;        // e.g. "s2"
  path: string;         // filename relative to out/<concept>/
  type?: string;        // "photo" | "portrait" | "illustration" | "animation" | "data-anim"
  source?: string;
  attribution?: string;
}

async function loadSchema(templateName: string): Promise<z.ZodObject<any>> {
  const schemaPath = path.join(ROOT, "templates", templateName, "schema.ts");
  const mod = await import(schemaPath);
  const schema = Object.values(mod)[0] as z.ZodObject<any>;
  return schema;
}

/* ────────────────────────────────────────────────────────────────────
   Image-led: per-scene visual HTML
   ──────────────────────────────────────────────────────────────────── */

/**
 * Infer the asset type from its file extension when the manifest entry
 * doesn't supply one (legacy entries from before the type field existed).
 */
function inferType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".json") return "animation";
  if (ext === ".svg") return "illustration";
  return "photo";
}

/**
 * Render the visual mount for a single scene. The compose stage emits
 * exactly one of these blocks per scene; the resulting HTML is substituted
 * into the {{Sn_VISUAL_HTML}} slot in the template.
 */
function renderSceneVisual(
  sceneId: string,
  sceneTitle: string,
  asset: AssetEntry | null,
): string {
  if (!asset) {
    // No asset: stylized gradient fallback with the scene title in big type.
    return `<div class="scene-visual is-fallback" id="visual-${sceneId}">
      <div class="fallback-title">${escapeHtml(sceneTitle)}</div>
    </div>`;
  }

  const type = asset.type ?? inferType(asset.path);
  const src = `./${asset.path}`;

  switch (type) {
    case "photo":
    case "portrait":
      return `<div class="scene-visual is-photo" id="visual-${sceneId}">
        <img class="bg-image" src="${src}" alt="" />
      </div>`;

    case "illustration":
      // For SVG illustrations we still use <img> (Chromium renders SVG fine
      // through <img>, and we don't need to inline the SVG markup unless we
      // want CSS-based styling of internal elements).
      return `<div class="scene-visual is-illustration" id="visual-${sceneId}">
        <img class="bg-svg" src="${src}" alt="" />
      </div>`;

    case "animation":
      // Lottie JSON. The lottie-init.js script picks this up post-DOMContentLoaded.
      return `<div class="scene-visual is-animation" id="visual-${sceneId}">
        <div class="lottie-mount" data-lottie-src="${src}" data-loop="true" data-autoplay="true"></div>
      </div>`;

    case "data-anim":
      // Inline SVG that's already been generated at fetch time.
      // The asset's `path` for data-anim points to a generated .svg.
      return `<div class="scene-visual is-data" id="visual-${sceneId}">
        <img class="bg-svg" src="${src}" alt="" />
      </div>`;

    default:
      console.warn(`[compose] unknown asset type "${type}" for ${sceneId}, treating as photo`);
      return `<div class="scene-visual is-photo" id="visual-${sceneId}">
        <img class="bg-image" src="${src}" alt="" />
      </div>`;
  }
}

/* ────────────────────────────────────────────────────────────────────
   Caption strip — word mode (with WhisperX) or sentence mode (fallback)
   ──────────────────────────────────────────────────────────────────── */

/**
 * Build the caption strip HTML.
 *
 * In WORD mode (WhisperX timings present), we group words into sentences
 * (split on . ! ?) and emit one <p class="caption-sentence"> per sentence,
 * stacked at the same bottom position. Each sentence holds <span class="word">
 * children with their own start/end timings for karaoke highlighting.
 *
 * Each sentence has data-sent-start / data-sent-end based on its first/last
 * word — the JS fades sentences in/out at those times so only one sentence
 * is visible at a time.
 *
 * In SENTENCE-only mode (no WhisperX), we estimate sentence timings from
 * scenes.json proportionally to scene duration.
 */
function buildCaptionStripHtml(
  timings: Timings,
  scenes: Scene[],
  actorAName?: string,
  actorBName?: string,
): { html: string; words: any[]; sentences: any[] } {
  const hasWords = !!(timings.words && timings.words.length > 0);

  if (hasWords) {
    const actorRe = (name?: string) =>
      name ? new RegExp(`^${escapeRegex(name)}[.,!?:;]?$`, "i") : null;
    const reA = actorRe(actorAName);
    const reB = actorRe(actorBName);

    // WhisperX sometimes emits null start/end for short words it couldn't
    // align (numbers, abbreviations). Fill those in by linear interpolation
    // between neighbouring words that DO have timings, so every word ends up
    // with numeric start/end.
    const rawWords = timings.words!;
    const fixedWords = rawWords.map((w, i) => ({ ...w }));
    for (let i = 0; i < fixedWords.length; i++) {
      const w = fixedWords[i];
      if (w.start != null && w.end != null) continue;
      // Find prev and next valid timings
      let prev = i - 1;
      while (prev >= 0 && fixedWords[prev].end == null) prev--;
      let next = i + 1;
      while (next < fixedWords.length && fixedWords[next].start == null) next++;
      const prevEnd = prev >= 0 ? fixedWords[prev].end : 0;
      const nextStart = next < fixedWords.length ? fixedWords[next].start : prevEnd + 0.5;
      // Distribute the gap evenly between the unaligned words in this run.
      // Find the run [first, last] of consecutive null-timed words containing i.
      let first = i, last = i;
      while (first > 0 && (fixedWords[first - 1].start == null || fixedWords[first - 1].end == null)) first--;
      while (last < fixedWords.length - 1 && (fixedWords[last + 1].start == null || fixedWords[last + 1].end == null)) last++;
      const runLen = last - first + 1;
      const slot = (nextStart - prevEnd) / Math.max(1, runLen);
      const localIdx = i - first;
      fixedWords[i].start = prevEnd + slot * localIdx;
      fixedWords[i].end = prevEnd + slot * (localIdx + 1);
    }

    // Group words into sentences by walking the array and splitting whenever
    // a word ends in sentence-terminating punctuation.
    type W = { word: string; start: number; end: number };
    type S = { words: W[]; start: number; end: number };
    const groups: S[] = [];
    let cur: S | null = null;
    for (const w of fixedWords) {
      if (!cur) cur = { words: [], start: w.start, end: w.end };
      cur.words.push(w);
      cur.end = w.end;
      if (/[.!?]$/.test(w.word.trim())) {
        groups.push(cur);
        cur = null;
      }
    }
    if (cur && cur.words.length > 0) groups.push(cur);

    // Convert groups into HTML
    const sentencesHtml = groups.map((g, gi) => {
      const wordSpans = g.words.map((w) => {
        let actor = "";
        const stripped = w.word.replace(/[^\w'-]/g, "");
        if (reA && reA.test(stripped)) actor = "a";
        else if (reB && reB.test(stripped)) actor = "b";
        const actorAttr = actor ? ` data-actor="${actor}"` : "";
        // Use data-w-start / data-w-end (NOT data-start) — HyperFrames
        // auto-gates elements with data-start. Inline animation-delay drives
        // the CSS @keyframes word-pop highlight exactly when the word is
        // spoken — pure CSS, deterministic under frame-capture seeking.
        const styleAttr = ` style="animation-delay: ${w.start.toFixed(3)}s"`;
        return `<span class="word"${actorAttr} data-w-start="${w.start.toFixed(3)}" data-w-end="${w.end.toFixed(3)}"${styleAttr}>${escapeHtml(w.word)}</span>`;
      }).join(" ");
      return `<p class="caption-sentence" data-sent-idx="${gi}" data-sent-start="${g.start.toFixed(3)}" data-sent-end="${g.end.toFixed(3)}">${wordSpans}</p>`;
    }).join("\n      ");

    // Build the JS-readable sentences array (for fade-in/out timing) and
    // the words array (for per-word highlighting).
    const sentences = groups.map((g, gi) => ({
      idx: gi,
      start: g.start,
      end: g.end,
      // duration ≈ time between this sentence start and next sentence start
      duration: g.end - g.start,
    }));

    return { html: sentencesHtml, words: timings.words!, sentences };
  }

  // SENTENCE-ONLY MODE (no WhisperX): split each scene's text proportionally
  const sentences: Array<{ text: string; start: number; duration: number }> = [];
  for (const scene of scenes) {
    const splits = scene.text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (splits.length === 0) continue;
    const per = scene.duration / splits.length;
    for (let i = 0; i < splits.length; i++) {
      sentences.push({
        text: splits[i],
        start: scene.start + i * per,
        duration: per,
      });
    }
  }

  const html = sentences.map((s) =>
    `<p class="caption-sentence" data-start="${s.start.toFixed(3)}" data-duration="${s.duration.toFixed(3)}">${escapeHtml(s.text)}</p>`
  ).join("\n      ");

  return { html, words: [], sentences };
}

/* ────────────────────────────────────────────────────────────────────
   Legacy template helpers (preserved for seen-vs-unseen)
   ──────────────────────────────────────────────────────────────────── */

function buildIllustrationHtml(slots: Record<string, string>, templateName: string): string {
  if (templateName !== "seen-vs-unseen") return "";

  if (slots.s2_image) {
    return `<div class="illustration"><img src="${slots.s2_image}" alt="Illustration" /></div>`;
  }

  // Fallback: the classic broken-window shop SVG
  const sign = slots.shop_sign || "";
  return `<div class="shop">
      <div class="frame"></div>
      <div class="sign">${sign}</div>
      <div class="window-pane">
        <div class="crack" id="crack">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <g stroke="#0e0d0c" stroke-width="1.2" fill="none" stroke-linecap="round">
              <path d="M50,50 L20,15"/><path d="M50,50 L85,18"/>
              <path d="M50,50 L92,55"/><path d="M50,50 L78,92"/>
              <path d="M50,50 L18,88"/><path d="M50,50 L8,52"/>
              <path d="M30,32 L40,10"/><path d="M68,30 L75,8"/>
              <path d="M72,68 L94,78"/><path d="M28,68 L10,76"/>
            </g>
          </svg>
        </div>
      </div>
    </div>
    <div class="rock" id="rock"></div>`;
}

/* ────────────────────────────────────────────────────────────────────
   Utilities
   ──────────────────────────────────────────────────────────────────── */

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

/* ────────────────────────────────────────────────────────────────────
   Main
   ──────────────────────────────────────────────────────────────────── */

async function main() {
  const concept = process.argv[2];
  if (!concept) {
    console.error("usage: bun run pipeline/3-compose.ts <concept>");
    process.exit(1);
  }

  const scriptPath = path.join(ROOT, "scripts", `${concept}.md`);
  const outDir = path.join(ROOT, "out", concept);
  const timingsPath = path.join(outDir, "timings.json");
  const scenesJsonPath = path.join(outDir, "scenes.json");

  const script = matter(await fs.readFile(scriptPath, "utf8"));
  const templateName = (script.data.template ?? "claim-card") as string;
  const templateDir = path.join(ROOT, "templates", templateName);

  // Validate template exists
  if (!(await exists(templateDir))) {
    throw new Error(`Template "${templateName}" not found at ${templateDir}`);
  }

  // Validate slots against schema
  const schema = await loadSchema(templateName);
  const rawSlots = (script.data.slots ?? {}) as Record<string, string>;
  // For image-led templates the script may not have any slots — that's fine.
  // We pass through whatever's present and let zod validate.
  const parseResult = schema.safeParse(rawSlots);
  if (!parseResult.success) {
    console.error(`[compose] slot validation failed for template "${templateName}":`);
    for (const issue of parseResult.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  const slots = parseResult.data as Record<string, string>;

  // Read template HTML
  const templatePath = path.join(templateDir, "composition.template.html");
  let template = await fs.readFile(templatePath, "utf8");

  // Detect mode by sniffing for the image-led visual slots.
  const isImageLed = /\{\{S\d_VISUAL_HTML\}\}/.test(template);

  // Read timings
  const timings: Timings = JSON.parse(await fs.readFile(timingsPath, "utf8"));

  // Build base data map: uppercase slot keys + general fields
  const eyebrow = slots.eyebrow ?? "";
  const brand = slots.outro_brand ?? process.env.BRAND_MARK ?? "";

  const data: Record<string, string | number> = {
    TITLE: script.data.title ?? concept,
    CONCEPT_ID: concept,
    EYEBROW: eyebrow,
    OUTRO_BRAND: brand,
    // Chrome is opt-in: an empty slot emits no element at all, rather than an
    // empty pill that still paints a background. Set `eyebrow:` / `outro_brand:`
    // in script frontmatter to turn them on.
    EYEBROW_BLOCK: eyebrow
      ? `<div class="eyebrow-pill">${escapeHtml(eyebrow)}</div>`
      : "",
    BRAND_BLOCK: brand
      ? `<div class="brand-mark">${escapeHtml(brand)}</div>`
      : "",
  };

  for (const [key, val] of Object.entries(slots)) {
    data[key.toUpperCase()] = val;
  }

  // Read assets manifest
  const manifestPath = path.join(outDir, "assets.json");
  let manifest: AssetEntry[] = [];
  if (await exists(manifestPath)) {
    manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as AssetEntry[];
  }
  const manifestByScene = new Map<string, AssetEntry>(
    manifest.filter((m) => m.path).map((m) => [m.scene, m])
  );

  if (isImageLed) {
    // Per-scene visual HTML
    for (const sceneId of ["s1", "s2", "s3", "s4", "s5"]) {
      const sceneTitle = timings.scenes[sceneId]?.title ?? "";
      const asset = manifestByScene.get(sceneId) ?? null;
      data[`${sceneId.toUpperCase()}_VISUAL_HTML`] = renderSceneVisual(sceneId, sceneTitle, asset);
    }

    // Caption strip — needs per-scene text from scenes.json
    let scenes: Scene[] = [];
    if (await exists(scenesJsonPath)) {
      const scenesData = JSON.parse(await fs.readFile(scenesJsonPath, "utf8"));
      scenes = (scenesData.scenes ?? []) as Scene[];
    }

    const captions = buildCaptionStripHtml(
      timings,
      scenes,
      slots.actor_a_name,
      slots.actor_b_name,
    );
    data.CAPTION_STRIP_HTML = captions.html;

    // Inject __WORDS__ and __SENTENCES__ later (after general substitution)
    const wordsJson = JSON.stringify(captions.words);
    const sentencesJson = JSON.stringify(captions.sentences);
    template = template.replace("/*__WORDS__*/[]", wordsJson);
    template = template.replace("/*__SENTENCES__*/[]", sentencesJson);

    // Type-mix soft check: warn if all five scenes resolve to the same type
    const types = new Set<string>();
    for (const sid of ["s1", "s2", "s3", "s4", "s5"]) {
      const a = manifestByScene.get(sid);
      types.add(a ? (a.type ?? inferType(a.path)) : "fallback");
    }
    if (types.size === 1) {
      const only = [...types][0];
      console.warn(`[compose] all 5 scenes use type "${only}" — consider adding an animation scene`);
    }
  } else {
    // Legacy path: per-template asset slot mapping
    const assetSlotMap: Record<string, Record<string, string>> = {
      "figure-spotlight": { s2: "portrait_image" },
      "seen-vs-unseen": { s2: "s2_image" },
      "argument-card": {},
    };
    const slotMap = assetSlotMap[templateName] ?? {};
    for (const entry of manifest) {
      if (!entry.path) continue;
      const slotName = slotMap[entry.scene];
      if (slotName) {
        data[slotName.toUpperCase()] = `./${entry.path}`;
        slots[slotName] = `./${entry.path}`;
      }
    }
    if (templateName === "seen-vs-unseen") {
      data.S2_ILLUSTRATION_HTML = buildIllustrationHtml(slots, templateName);
    }
  }

  // Fill scene timings (used by all templates)
  for (const [id, t] of Object.entries(timings.scenes)) {
    data[`${id.toUpperCase()}_START`] = t.start.toFixed(3);
    data[`${id.toUpperCase()}_DURATION`] = t.duration.toFixed(3);
  }
  data.TOTAL = timings.total.toFixed(3);

  // {{KEY}} substitution
  template = template.replace(/\{\{(\w+)\}\}/g, (_m, key) => {
    if (!(key in data)) {
      console.warn(`[compose] unfilled slot: ${key}`);
      return "";
    }
    return String(data[key]);
  });

  // Inject TIMINGS + TOTAL into inline <script>
  template = template.replace("/*__TIMINGS__*/{}", JSON.stringify(timings.scenes));
  template = template.replace("/*__TOTAL__*/0", String(timings.total));

  // Inline karaoke-captions.js into the composition template's main script.
  // We can't reliably share variables across separate <script> tags inside
  // a HyperFrames-rendered page, so we inline the renderer's contents at the
  // /*__KARAOKE_CAPTIONS__*/ marker.
  if (isImageLed) {
    const karaokePath = path.join(ROOT, "templates", "_base", "karaoke-captions.js");
    if (await exists(karaokePath)) {
      const karaokeJs = await fs.readFile(karaokePath, "utf8");
      template = template.replace("/*__KARAOKE_CAPTIONS__*/", karaokeJs);
    }
  }

  // Copy assets from assets/library/<concept>/ into out/<concept>/ if they exist
  const assetsDir = path.join(ROOT, "assets", "library", concept);
  if (await exists(assetsDir)) {
    const assetFiles = await fs.readdir(assetsDir);
    for (const f of assetFiles) {
      await fs.copyFile(path.join(assetsDir, f), path.join(outDir, f));
      console.log(`[compose] copied asset ${f}`);
    }
  }

  // Trim music.mp3 to narration duration so HyperFrames doesn't extend the
  // composition to the full track length. Fade out over the last 0.8s.
  // Idempotent: skips if already within ±1s of target.
  const musicPath = path.join(outDir, "music.mp3");
  if (await exists(musicPath)) {
    const target = timings.total + 0.5;  // slight tail
    let currentDur = Infinity;
    try {
      const { execSync } = require("node:child_process");
      const out = execSync(
        `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${musicPath}"`,
        { encoding: "utf8" }
      );
      currentDur = parseFloat(out.trim());
    } catch {}

    if (Math.abs(currentDur - target) <= 1.0) {
      console.log(`[compose] music.mp3 already ${currentDur.toFixed(2)}s (target ${target.toFixed(2)}s) — skip trim`);
    } else {
      const fadeStart = Math.max(0, target - 0.8);
      const tmp = musicPath + ".trim.mp3";
      try {
        await new Promise<void>((resolve, reject) => {
          const { spawn } = require("node:child_process");
          const ff = spawn("ffmpeg", [
            "-y", "-i", musicPath,
            "-t", String(target.toFixed(3)),
            "-af", `afade=t=out:st=${fadeStart.toFixed(3)}:d=0.8`,
            "-c:a", "libmp3lame", "-q:a", "4",
            tmp,
          ], { stdio: "ignore" });
          ff.on("exit", (code: number) => code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)));
          ff.on("error", reject);
        });
        await fs.rename(tmp, musicPath);
        console.log(`[compose] trimmed music.mp3 from ${currentDur.toFixed(2)}s to ${target.toFixed(2)}s`);
      } catch (e: any) {
        console.warn(`[compose] music trim failed (${e.message}) — continuing with full-length music`);
        try { await fs.unlink(tmp); } catch {}
      }
    }
  }

  // For image-led templates, copy the shared JS modules
  if (isImageLed) {
    const baseDir = path.join(ROOT, "templates", "_base");
    for (const f of ["lottie-init.js", "karaoke-captions.js"]) {
      const src = path.join(baseDir, f);
      if (await exists(src)) {
        await fs.copyFile(src, path.join(outDir, f));
        console.log(`[compose] copied ${f}`);
      }
    }
  }

  // Write index.html
  await fs.writeFile(path.join(outDir, "index.html"), template);
  console.log(`[compose] wrote index.html (${isImageLed ? "image-led" : "legacy"} mode)`);

  // Build styles.css with @import inlined
  const chromeCss = await fs.readFile(path.join(ROOT, "templates", "_base", "chrome.css"), "utf8");
  let templateCss = await fs.readFile(path.join(templateDir, "styles.css"), "utf8");
  templateCss = templateCss.replace(/@import\s+["'][^"']*chrome\.css["'];?\s*/, chromeCss + "\n");
  await fs.writeFile(path.join(outDir, "styles.css"), templateCss);
  console.log(`[compose] wrote styles.css (chrome inlined)`);

  // HyperFrames project files
  await fs.writeFile(path.join(outDir, "hyperframes.json"), JSON.stringify({
    "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
    "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
    "paths": { "blocks": "compositions", "components": "compositions/components", "assets": "assets" }
  }, null, 2));

  await fs.writeFile(path.join(outDir, "package.json"), JSON.stringify({
    name: concept,
    private: true,
    type: "module"
  }, null, 2));

  await fs.writeFile(path.join(outDir, "meta.json"), JSON.stringify({
    id: concept,
    name: concept,
    template: templateName,
    createdAt: new Date().toISOString()
  }, null, 2));

  console.log(`[compose] wrote project files`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
