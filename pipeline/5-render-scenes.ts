/**
 * Stage 5: Render scenes via Motion Canvas.
 *
 * Reads scripts/<slug>.md frontmatter; for each scene with a `visual` spec,
 * rewrites motion-canvas-project/src/render-scene.tsx to dispatch to the
 * matching primitive with the scene's data, then drives the dev-server UI
 * via Playwright to render an MP4. Output goes to out/<slug>/scenes/.
 *
 * Prerequisites:
 *   - Motion Canvas dev server must be running on localhost:5180.
 *     (cd motion-canvas-project && npx vite --port 5180)
 *
 * Outputs:
 *   - out/<slug>/scenes/scene-N.mp4 (one per scene)
 *   - out/<slug>/scenes/scene-manifest.json
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MC_PROJECT = path.join(ROOT, "motion-canvas-project");
const MC_OUTPUT = path.join(MC_PROJECT, "output");
const ACTIVE_SCENE_FILE = path.join(MC_PROJECT, "src", "render-scene.tsx");

const PORT = 5180;

// Map of `visual` → import path + factory function name in the primitive module.
const PRIMITIVES: Record<string, { module: string; fn: string }> = {
  "concept-diagram":  { module: "./primitives/concept-diagram",  fn: "conceptDiagramScene" },
  "data-bar":         { module: "./primitives/data-bar",         fn: "dataBarScene" },
  "quote-reveal":     { module: "./primitives/quote-reveal",     fn: "quoteRevealScene" },
  "comparison":       { module: "./primitives/comparison",       fn: "comparisonScene" },
  "causal-chain":     { module: "./primitives/causal-chain",     fn: "causalChainScene" },
  "principle-card":   { module: "./primitives/principle-card",   fn: "principleCardScene" },
  "data-reveal":      { module: "./primitives/data-reveal",      fn: "dataRevealScene" },
  "list-bullets":     { module: "./primitives/list-bullets",     fn: "listBulletsScene" },
  "timeline":         { module: "./primitives/timeline",         fn: "timelineScene" },
  "photo-ken-burns":  { module: "./primitives/photo-ken-burns",  fn: "photoKenBurnsScene" },
  "line-graph":       { module: "./primitives/line-graph",       fn: "lineGraphScene" },
  "montage":          { module: "./primitives/montage",          fn: "montageScene" },
  "yt-field":         { module: "./bespoke/yt-field",            fn: "ytFieldScene" },
  "yt-cod":           { module: "./bespoke/yt-cod",              fn: "ytCodScene" },
  "yt-split":         { module: "./bespoke/yt-split",            fn: "ytSplitScene" },
  "yt-fixes":         { module: "./bespoke/yt-fixes",            fn: "ytFixesScene" },
  "yt-principles":    { module: "./bespoke/yt-principles",       fn: "ytPrinciplesScene" },
  "yt-nobel":         { module: "./bespoke/yt-nobel",            fn: "ytNobelScene" },
  "yt-close":         { module: "./bespoke/yt-close",            fn: "ytCloseScene" },
};

interface SceneSpec {
  visual: string;
  data: Record<string, unknown>;
}

/**
 * For photo-ken-burns: resolve `src` so Motion Canvas can load it.
 * Caches into assets/library/<slug>/ AND copies into motion-canvas-project/public/photos/
 * so Vite serves it at /photos/<filename>. Returns data with src=/photos/<file>.
 */
async function resolvePhotoSrc(slug: string, sceneIdx: number, data: any): Promise<any> {
  const subject: string | undefined = data.subject;
  let cached: string | null = null;

  // Determine filename
  const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  let filename: string;

  if (data.src && (data.src.startsWith("http://") || data.src.startsWith("https://"))) {
    // Direct URL — fetch + cache
    filename = `s${sceneIdx + 1}-url-${slugify(data.src.split("/").pop() ?? "img")}.jpg`;
    const cacheDir = path.join(ROOT, "assets", "library", slug);
    await fs.mkdir(cacheDir, { recursive: true });
    cached = path.join(cacheDir, filename);
    try {
      await fs.access(cached);
    } catch {
      const r = await fetch(data.src);
      if (!r.ok) throw new Error(`URL fetch failed ${r.status}: ${data.src}`);
      await fs.writeFile(cached, Buffer.from(await r.arrayBuffer()));
    }
  } else if (subject) {
    // Pexels auto-fetch by subject
    filename = `s${sceneIdx + 1}-photo-${slugify(subject)}.jpg`;
    const cacheDir = path.join(ROOT, "assets", "library", slug);
    await fs.mkdir(cacheDir, { recursive: true });
    cached = path.join(cacheDir, filename);
    try {
      await fs.access(cached);
      console.log(`[render-scenes] photo cache hit: ${filename}`);
    } catch {
      const apiKey = process.env.PEXELS_API_KEY;
      if (!apiKey) throw new Error("PEXELS_API_KEY not set");
      console.log(`[render-scenes] fetching from Pexels: "${subject}"`);
      const resp = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(subject)}&per_page=5&orientation=portrait`, {
        headers: { Authorization: apiKey },
      });
      if (!resp.ok) throw new Error(`Pexels search failed: ${resp.status}`);
      const json = (await resp.json()) as { photos?: Array<{ src?: { large2x?: string; large?: string; original?: string } }> };
      const url = json.photos?.[0]?.src?.large2x ?? json.photos?.[0]?.src?.large ?? json.photos?.[0]?.src?.original;
      if (!url) throw new Error(`No Pexels results for "${subject}"`);
      const imgRes = await fetch(url);
      if (!imgRes.ok) throw new Error(`Pexels image download failed: ${imgRes.status}`);
      await fs.writeFile(cached, Buffer.from(await imgRes.arrayBuffer()));
    }
  } else {
    throw new Error(`photo-ken-burns scene ${sceneIdx + 1}: requires either 'src' (URL) or 'subject' (search query)`);
  }

  // Copy into Vite public dir so Motion Canvas <Img> can fetch it
  const publicPhotosDir = path.join(MC_PROJECT, "public", "photos");
  await fs.mkdir(publicPhotosDir, { recursive: true });
  const publicPath = path.join(publicPhotosDir, filename);
  await fs.copyFile(cached, publicPath);
  return { ...data, src: `/photos/${filename}` };
}

/** Rewrite render-scene.tsx so the dev server's HMR picks up the new spec. */
async function writeActiveScene(spec: SceneSpec, slug: string, sceneIdx: number): Promise<void> {
  // Bespoke escape hatch: a hand-authored, per-video Motion Canvas scene (unique
  // animation, NOT a reusable template). Frontmatter: { visual: custom, data: { module: "./bespoke/<file>" } }
  // where the module default-exports a makeScene2D(...). This is the path for the
  // "each video gets unique animation" direction.
  if (spec.visual === "custom") {
    const mod = (spec.data as any)?.module;
    if (!mod) throw new Error(`custom scene ${sceneIdx + 1} requires data.module (e.g. "./bespoke/foo")`);
    await fs.writeFile(ACTIVE_SCENE_FILE,
      `// Auto-generated by pipeline/5-render-scenes.ts. Bespoke custom scene.\nexport { default } from "${mod}";\n`,
      "utf8");
    return;
  }
  const prim = PRIMITIVES[spec.visual];
  if (!prim) throw new Error(`Unknown visual primitive: ${spec.visual}`);
  let data = spec.data;
  // Auto-fetch image for photo-ken-burns if subject given but no src
  if (spec.visual === "photo-ken-burns") {
    data = await resolvePhotoSrc(slug, sceneIdx, data);
  }
  const dataLiteral = JSON.stringify(data, null, 2);
  const content = `// Auto-generated by pipeline/5-render-scenes.ts. DO NOT EDIT MANUALLY.
import { ${prim.fn} } from "${prim.module}";
export default ${prim.fn}(${dataLiteral} as any);
`;
  await fs.writeFile(ACTIVE_SCENE_FILE, content, "utf8");
}

/** Wait for HMR to settle. */
async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Drive the running dev server's UI to render the active scene. */
async function renderActiveScene(outputMp4: string, timeoutMs = 180000): Promise<void> {
  // Snapshot output dir
  let before = new Set<string>();
  try {
    const files = await fs.readdir(MC_OUTPUT);
    before = new Set(files);
  } catch {
    await fs.mkdir(MC_OUTPUT, { recursive: true });
  }

  // Use Playwright via Node script in motion-canvas-project (it has the dep).
  // Spawn synchronously; the headless driver writes to MC_OUTPUT/ then we move.
  const result = spawnSync("node", [
    "render-headless.mjs",
    `--port=${PORT}`,
    `--out=${MC_OUTPUT}`,
    `--timeout=${timeoutMs}`,
  ], {
    cwd: MC_PROJECT,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`Render driver exited ${result.status}`);
  }

  // Find the new file and move to outputMp4
  const after = await fs.readdir(MC_OUTPUT);
  const newFiles = after.filter((f) => !before.has(f) && f.endsWith(".mp4"));
  if (newFiles.length === 0) {
    throw new Error(`No new MP4 in ${MC_OUTPUT}`);
  }
  const produced = newFiles[0];
  await fs.mkdir(path.dirname(outputMp4), { recursive: true });
  await fs.rename(path.join(MC_OUTPUT, produced), outputMp4);
}

/** Probe MP4 duration via ffprobe. */
function probeDuration(file: string): number {
  const r = spawnSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    file,
  ], { encoding: "utf8" });
  return parseFloat((r.stdout || "0").trim());
}

async function checkDevServer(): Promise<boolean> {
  try {
    const r = await fetch(`http://localhost:${PORT}/`);
    return r.ok;
  } catch {
    return false;
  }
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: bun run pipeline/5-render-scenes.ts <slug>");
    process.exit(1);
  }

  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);
  const script = matter(await fs.readFile(scriptPath, "utf8"));
  const fmScenes = (script.data.scenes ?? []) as SceneSpec[];
  if (!Array.isArray(fmScenes) || fmScenes.length === 0) {
    throw new Error(`scripts/${slug}.md frontmatter has no \`scenes\` array (V3 visual specs)`);
  }

  if (!(await checkDevServer())) {
    throw new Error(
      `Motion Canvas dev server not running on port ${PORT}.\n` +
      `Start it: cd motion-canvas-project && npx vite --port ${PORT}`,
    );
  }

  // Per-scene narration durations (from stage 1) — injected into scene data so
  // duration-aware scenes (montage) fill EXACTLY the narration span: no blank
  // tail, no audio/visual drift, cuts ride the words.
  let narrDurations: number[] = [];
  try {
    const sd = JSON.parse(await fs.readFile(path.join(ROOT, "out", slug, "scenes.json"), "utf8"));
    narrDurations = (sd.scenes ?? []).map((s: any) => s.duration);
  } catch { /* isolated render without narration — fine */ }

  const scenesDir = path.join(ROOT, "out", slug, "scenes");
  await fs.mkdir(scenesDir, { recursive: true });

  const manifest: Array<{ index: number; file: string; duration_s: number; visual: string }> = [];
  let totalDuration = 0;

  for (let i = 0; i < fmScenes.length; i++) {
    const spec = fmScenes[i];
    if (narrDurations[i] != null) (spec.data as any).durationS = narrDurations[i];
    const sceneNum = i + 1;
    const outFile = path.join(scenesDir, `scene-${sceneNum}.mp4`);

    console.log(`\n[render-scenes] ${sceneNum}/${fmScenes.length} — visual=${spec.visual}`);

    await writeActiveScene(spec, slug, i);
    // Give Vite HMR a moment to recompile
    await sleep(2000);

    await renderActiveScene(outFile);

    const dur = probeDuration(outFile);
    totalDuration += dur;
    manifest.push({
      index: sceneNum,
      file: `scene-${sceneNum}.mp4`,
      duration_s: dur,
      visual: spec.visual,
    });
    console.log(`[render-scenes] scene-${sceneNum}.mp4 — ${dur.toFixed(2)}s`);
  }

  const manifestPath = path.join(scenesDir, "scene-manifest.json");
  await fs.writeFile(manifestPath, JSON.stringify({
    slug,
    scenes: manifest,
    total_duration_s: totalDuration,
  }, null, 2));
  console.log(`\n[render-scenes] DONE — ${manifest.length} scenes, ${totalDuration.toFixed(2)}s total`);
  console.log(`[render-scenes] manifest: ${manifestPath}`);
}

main().catch((e) => {
  console.error(`\n[render-scenes] FAILED — ${e.message ?? e}`);
  process.exit(1);
});
