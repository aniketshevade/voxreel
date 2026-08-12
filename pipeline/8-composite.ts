/**
 * Stage 8: Composite scenes + narration + captions + music via HyperFrames.
 *
 * Inputs (all in out/<slug>/):
 *   - scenes/scene-manifest.json  (per-scene MP4 clips + durations)
 *   - narration.wav                (Chatterbox TTS output)
 *   - timings.json                 (WhisperX word-level alignment)
 *   - scenes.json                  (scene text bodies)
 *   - music.mp3                    (optional bg music, faded + leveled)
 *
 * Output:
 *   - out/<slug>/composite/index.html, styles.css, hyperframes.json, etc.
 *   - out/<slug>/reel.mp4 (final composited output)
 *
 * Compositing model:
 *   - Each scene clip plays in its own <video> tag with data-start/duration
 *     to control visibility. HyperFrames auto-gates these.
 *   - Narration is one continuous <audio> at data-start="0".
 *   - Music is one continuous <audio> at data-start="0" data-volume="0.12".
 *   - Caption strip overlays scenes — sentence-grouped <p> with word spans
 *     animated via CSS keyframes (from V2 karaoke system).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

interface SceneManifest {
  slug: string;
  scenes: Array<{ index: number; file: string; duration_s: number; visual: string }>;
  total_duration_s: number;
}

interface Timings {
  total: number;
  scenes: Record<string, { start: number; duration: number; title: string }>;
  words?: Array<{ word: string; start: number; end: number }>;
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

/** Build the karaoke caption strip HTML (sentence-grouped, word-level CSS keyframes). */
function buildCaptionStrip(timings: Timings): string {
  if (!timings.words || timings.words.length === 0) {
    return "";
  }
  // Fill null timings via interpolation (same as V2 compose)
  const words = timings.words.map((w) => ({ ...w }));
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.start != null && w.end != null) continue;
    let prev = i - 1;
    while (prev >= 0 && words[prev].end == null) prev--;
    let next = i + 1;
    while (next < words.length && words[next].start == null) next++;
    const prevEnd = prev >= 0 ? words[prev].end : 0;
    const nextStart = next < words.length ? words[next].start : prevEnd + 0.5;
    let first = i, last = i;
    while (first > 0 && (words[first - 1].start == null || words[first - 1].end == null)) first--;
    while (last < words.length - 1 && (words[last + 1].start == null || words[last + 1].end == null)) last++;
    const runLen = last - first + 1;
    const slot = (nextStart - prevEnd) / Math.max(1, runLen);
    const localIdx = i - first;
    words[i].start = prevEnd + slot * localIdx;
    words[i].end = prevEnd + slot * (localIdx + 1);
  }

  // Group by sentence-terminating punctuation, then split long sentences
  // (> MAX_WORDS) at comma/colon boundaries so caption text fits the screen.
  type Sentence = { words: typeof words; start: number; end: number };
  const MAX_WORDS = 12;
  const rawGroups: Sentence[] = [];
  let cur: Sentence | null = null;
  for (const w of words) {
    if (!cur) cur = { words: [], start: w.start, end: w.end };
    cur.words.push(w);
    cur.end = w.end;
    if (/[.!?]$/.test(w.word.trim())) {
      rawGroups.push(cur);
      cur = null;
    }
  }
  if (cur && cur.words.length > 0) rawGroups.push(cur);

  // Split too-long sentences at commas/colons. Each sub-chunk gets its own
  // start/end derived from word timings.
  const groups: Sentence[] = [];
  for (const g of rawGroups) {
    if (g.words.length <= MAX_WORDS) {
      groups.push(g);
      continue;
    }
    let chunk: Sentence | null = null;
    for (let i = 0; i < g.words.length; i++) {
      const w = g.words[i];
      if (!chunk) chunk = { words: [], start: w.start, end: w.end };
      chunk.words.push(w);
      chunk.end = w.end;
      const breakable = /[,;:]$/.test(w.word.trim());
      const tooLong   = chunk.words.length >= MAX_WORDS;
      const last      = i === g.words.length - 1;
      if (last || (tooLong && breakable) || chunk.words.length >= MAX_WORDS + 4) {
        groups.push(chunk);
        chunk = null;
      }
    }
    if (chunk && chunk.words.length > 0) groups.push(chunk);
  }

  return groups.map((g, gi) => {
    const wordSpans = g.words.map((w) =>
      `<span class="word" data-w-start="${w.start.toFixed(3)}" data-w-end="${w.end.toFixed(3)}" style="animation-delay: ${w.start.toFixed(3)}s">${escapeHtml(w.word)}</span>`
    ).join(" ");
    // Sentence span only (no tail). Keyframe handles fade-in/out timing
    // via percentages so no overlap with next sentence.
    const sentDur = g.end - g.start;
    const sentStyle = `animation-delay: ${g.start.toFixed(3)}s; animation-duration: ${sentDur.toFixed(3)}s`;
    return `<p class="caption-sentence" data-sent-idx="${gi}" data-sent-start="${g.start.toFixed(3)}" data-sent-end="${g.end.toFixed(3)}" style="${sentStyle}">${wordSpans}</p>`;
  }).join("\n      ");
}

function buildIndexHtml(opts: {
  slug: string;
  totalDuration: number;
  scenes: SceneManifest["scenes"];
  hasMusic: boolean;
  captionStripHtml: string;
  eyebrow?: string;
  brandMark?: string;
  format?: string;
}): string {
  const isYT = opts.format === "youtube-longform";
  const W = isYT ? 1920 : 1080;
  const H = isYT ? 1080 : 1920;
  // Scene clips are positioned sequentially. data-start = cumulative offset.
  let cursor = 0;
  const sceneVideos = opts.scenes.map((s) => {
    const start = cursor;
    cursor += s.duration_s;
    return `      <video class="scene-video" id="scene-video-${s.index}"
        data-start="${start.toFixed(3)}"
        data-duration="${s.duration_s.toFixed(3)}"
        data-track-index="0"
        src="./scenes/${s.file}"
        preload="auto"
        muted
        playsinline></video>`;
  }).join("\n");

  // Dip-to-cream transitions at each scene boundary. Implemented as ungated CSS
  // overlays (like the captions) so HyperFrames renders them reliably, and they
  // do NOT alter scene durations — so narration/caption sync is preserved.
  let dipCursor = 0;
  const dips = opts.scenes.slice(0, -1).map((s) => {
    dipCursor += s.duration_s;
    const delay = Math.max(0, dipCursor - 0.25);
    return `      <div class="transition-dip" style="animation-delay: ${delay.toFixed(3)}s"></div>`;
  }).join("\n");

  const musicTag = opts.hasMusic
    ? `<audio id="music" data-start="0" data-duration="${opts.totalDuration.toFixed(3)}" data-track-index="2" data-volume="0.12" src="./music.mp3" preload="auto" loop></audio>`
    : "";

  const chromeHtml = isYT
    ? `${opts.eyebrow ? `<div class="yt-chapter">${escapeHtml(opts.eyebrow)}</div>` : ""}
  <div class="yt-brand">${escapeHtml(opts.brandMark ?? process.env.BRAND_MARK ?? "")}</div>`
    : `${opts.eyebrow ? `<div class="eyebrow-pill">${escapeHtml(opts.eyebrow)}</div>` : ""}
  <div class="brand-mark">${escapeHtml(opts.brandMark ?? process.env.BRAND_MARK ?? "")}</div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(opts.slug)} — voxreel</title>
<link rel="stylesheet" href="./styles.css" />
</head>
<body>
<div id="root" data-composition-id="${escapeHtml(opts.slug)}" data-duration="${opts.totalDuration.toFixed(3)}" data-width="${W}" data-height="${H}">

  <div class="scenes-stage">
${sceneVideos}
  </div>
${dips}

  ${chromeHtml}

  <div class="caption-strip">
    ${opts.captionStripHtml}
  </div>

  <audio id="narration" data-start="0" data-duration="${opts.totalDuration.toFixed(3)}" data-track-index="1" src="./narration.wav" preload="auto"></audio>
  ${musicTag}

</div>
</body>
</html>
`;
}

function buildStylesCss(format?: string): string {
  if (format === "youtube-longform") {
    return `/* YouTube composite — 1920x1080, cleaner subtitles, distinct chrome */
* { box-sizing: border-box; margin: 0; padding: 0; }
:root { --bg:#f4ede2; --ink:#1c1812; --caption-active:#b8860b; }
html, body { margin:0; width:1920px; height:1080px; background:var(--bg); overflow:hidden; font-family: ui-sans-serif, "Inter", system-ui, sans-serif; }
#root { width:1920px; height:1080px; position:relative; overflow:hidden; background:var(--bg); }
.scenes-stage { position:absolute; inset:0; z-index:1; }
.scene-video { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center; }
.transition-dip { position:absolute; inset:0; z-index:15; background:var(--bg); opacity:0; pointer-events:none; animation-name:scene-dip; animation-duration:0.5s; animation-fill-mode:both; animation-timing-function:ease-in-out; }
@keyframes scene-dip { 0%{opacity:0} 45%{opacity:1} 55%{opacity:1} 100%{opacity:0} }
.caption-strip { position:absolute; left:0; right:0; bottom:0; height:30%; z-index:20; pointer-events:none; }
.caption-sentence { position:absolute; bottom:70px; left:240px; right:240px; margin:0; font-family: ui-sans-serif,"Inter",system-ui,sans-serif; font-weight:600; font-size:46px; line-height:1.2; letter-spacing:-0.01em; text-align:center; color:var(--ink); text-shadow: 0 0 12px rgba(244,237,226,0.95), 0 0 20px rgba(244,237,226,0.7), 0 2px 5px rgba(28,24,18,0.10); opacity:0; }
.caption-sentence[data-sent-start] { animation-name:sentence-fade; animation-fill-mode:both; animation-timing-function:ease-out; }
@keyframes sentence-fade { 0%{opacity:0} 8%{opacity:1} 90%{opacity:1} 100%{opacity:0} }
.caption-sentence .word { display:inline-block; color:var(--ink); margin:0 4px 0 0; animation-name:word-pop; animation-duration:0.3s; animation-iteration-count:1; animation-fill-mode:both; animation-timing-function:ease-out; animation-delay:9999s; }
@keyframes word-pop { 0%{color:var(--ink)} 30%{color:var(--caption-active)} 100%{color:var(--ink)} }
.yt-chapter { position:absolute; top:54px; left:64px; z-index:30; font-family: ui-monospace, Menlo, monospace; font-size:24px; letter-spacing:.22em; text-transform:uppercase; color:rgba(28,24,18,0.5); font-weight:600; }
.yt-brand { position:absolute; bottom:48px; right:64px; z-index:30; font-family: ui-monospace, monospace; font-size:22px; letter-spacing:.3em; text-transform:uppercase; color:rgba(28,24,18,0.4); }
audio { display:none; }
`;
  }
  return `/* V3 composite styles — image-led scene videos + karaoke caption overlay */

* { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --bg: #f4ede2;
  --ink: #1c1812;
  --caption-ink: #fff7e9;
  --caption-active: #facc15;
}

html, body {
  margin: 0;
  width: 1080px;
  height: 1920px;
  background: var(--bg);
  overflow: hidden;
  font-family: ui-sans-serif, "Inter", system-ui, sans-serif;
}

#root, .stage {
  width: 1080px;
  height: 1920px;
  position: relative;
  overflow: hidden;
  background: var(--bg);
}

/* Scenes stage — videos stacked, only one visible at a time (HyperFrames auto-gates) */
.scenes-stage {
  position: absolute;
  inset: 0;
  z-index: 1;
}

.scene-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

/* No dark scrim on cream V3 backgrounds — captions are dark on cream panel */

/* Scene transitions — brief dip-to-cream over each cut. z between scenes (1) and
   captions (20) so captions/chrome stay visible through the dip. Ungated = renders. */
.transition-dip {
  position: absolute;
  inset: 0;
  z-index: 15;
  background: var(--bg);
  opacity: 0;
  pointer-events: none;
  animation-name: scene-dip;
  animation-duration: 0.5s;
  animation-fill-mode: both;
  animation-timing-function: ease-in-out;
}
@keyframes scene-dip {
  0%   { opacity: 0; }
  45%  { opacity: 1; }
  55%  { opacity: 1; }
  100% { opacity: 0; }
}

/* Karaoke caption strip — same model as V2 image-led templates */
.caption-strip {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 35%;
  z-index: 20;
  pointer-events: none;
}

.caption-sentence {
  position: absolute;
  bottom: 180px;
  left: 80px;
  right: 80px;
  margin: 0;
  padding: 0;
  font-family: ui-sans-serif, "Inter", system-ui, sans-serif;
  font-weight: 700;
  font-size: 60px;
  line-height: 1.16;
  letter-spacing: -0.012em;
  text-align: center;
  color: var(--ink);
  text-shadow:
    0 0 14px rgba(244, 237, 226, 0.95),
    0 0 24px rgba(244, 237, 226, 0.75),
    0 2px 6px rgba(28, 24, 18, 0.10);
  opacity: 0;
}

.caption-sentence[data-sent-start] {
  animation-name: sentence-fade;
  animation-fill-mode: both;
  animation-timing-function: ease-out;
}

/* Snappy fade-in (10% of duration), long visible plateau, fast fade-out (10%).
   Sentences clipped to [start, end] = no tail overlap with next sentence. */
@keyframes sentence-fade {
  0%   { opacity: 0; }
  8%   { opacity: 1; }
  90%  { opacity: 1; }
  100% { opacity: 0; }
}

.caption-sentence .word {
  display: inline-block;
  color: var(--ink);
  margin: 0 4px 0 0;
  animation-name: word-pop;
  animation-duration: 0.32s;
  animation-iteration-count: 1;
  animation-fill-mode: both;
  animation-timing-function: ease-out;
  animation-delay: 9999s; /* overridden inline per-word */
}

@keyframes word-pop {
  0%   { color: var(--ink);            transform: translateY(0); }
  18%  { color: #b8860b;               transform: translateY(-3px); }   /* deep amber */
  60%  { color: #b8860b;               transform: translateY(0); }
  100% { color: var(--ink);            transform: translateY(0); }
}

/* Persistent chrome — eyebrow chip + brand mark over all scenes */
.eyebrow-pill {
  position: absolute;
  top: 64px;
  left: 64px;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 12px 22px;
  background: rgba(28, 24, 18, 0.88);
  color: #fff7e9;
  font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
  font-size: 22px;
  letter-spacing: .25em;
  text-transform: uppercase;
  font-weight: 600;
  border-radius: 999px;
  backdrop-filter: blur(8px);
}
.eyebrow-pill::before {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d97706;
}

.brand-mark {
  position: absolute;
  bottom: 64px;
  right: 64px;
  z-index: 30;
  font-family: ui-monospace, monospace;
  font-size: 20px;
  letter-spacing: .3em;
  text-transform: uppercase;
  color: var(--ink);
  opacity: 0.45;
}

audio { display: none; }
`;
}

async function runHyperframes(outDir: string, outputMp4: string): Promise<void> {
  // HyperFrames CLI render
  const args = [
    "hyperframes", "render", outDir,
    "--output", outputMp4,
    "--fps", "30",
    "--quality", "high",
    "--format", "mp4",
  ];
  console.log(`[composite] npx ${args.join(" ")}`);
  await new Promise<void>((resolve, reject) => {
    const child = spawn("npx", args, { stdio: "inherit", cwd: ROOT });
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`hyperframes exited ${code}`)));
    child.on("error", reject);
  });
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: bun run pipeline/8-composite.ts <slug>");
    process.exit(1);
  }

  const outDir = path.join(ROOT, "out", slug);
  const compositeDir = path.join(outDir, "composite");
  await fs.mkdir(compositeDir, { recursive: true });

  // Read script frontmatter for chrome (eyebrow, brand)
  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);
  let eyebrow: string | undefined;
  let brandMark: string | undefined;
  let format: string | undefined;
  if (await exists(scriptPath)) {
    const fm = matter(await fs.readFile(scriptPath, "utf8"));
    eyebrow = fm.data.eyebrow as string | undefined;
    brandMark = fm.data.brand_mark as string | undefined;
    format = fm.data.format as string | undefined;
  }

  // Read inputs
  const manifestPath = path.join(outDir, "scenes", "scene-manifest.json");
  if (!(await exists(manifestPath))) {
    throw new Error(`Missing ${manifestPath}. Run pipeline/5-render-scenes.ts first.`);
  }
  const manifest: SceneManifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));

  const timingsPath = path.join(outDir, "timings.json");
  let timings: Timings = { total: manifest.total_duration_s, scenes: {} };
  if (await exists(timingsPath)) {
    timings = JSON.parse(await fs.readFile(timingsPath, "utf8"));
  } else {
    console.warn(`[composite] no timings.json — captions will be skipped`);
  }

  // Total duration: derived from padded scenes (set later, after pad loop).
  const narrationPath = path.join(outDir, "narration.wav");
  let totalDuration = manifest.total_duration_s;

  // Build composite directory layout:
  //   composite/index.html
  //   composite/styles.css
  //   composite/scenes/scene-N.mp4
  //   composite/narration.wav
  //   composite/music.mp3 (optional)
  //   composite/hyperframes.json + package.json

  // Read narration scenes.json — per-scene narration durations
  const scenesJsonPath = path.join(outDir, "scenes.json");
  let narrationScenes: Array<{ id: string; duration: number; start: number; title: string; text: string }> = [];
  if (await exists(scenesJsonPath)) {
    const sd = JSON.parse(await fs.readFile(scenesJsonPath, "utf8"));
    narrationScenes = sd.scenes ?? [];
  }

  // Copy + pad scenes to match narration durations.
  // Each Motion Canvas clip plays its natural duration, then last frame
  // freezes for the remainder until narration scene ends. ffmpeg `tpad`
  // filter clones the final frame.
  const compositeScenesDir = path.join(compositeDir, "scenes");
  await fs.mkdir(compositeScenesDir, { recursive: true });
  const paddedDurations: number[] = [];
  for (let i = 0; i < manifest.scenes.length; i++) {
    const s = manifest.scenes[i];
    const src = path.join(outDir, "scenes", s.file);
    const dst = path.join(compositeScenesDir, s.file);
    const narrDur = narrationScenes[i]?.duration ?? s.duration_s;
    const padSecs = Math.max(0, narrDur - s.duration_s);
    const doPad = padSecs > 0.05;
    const finalDur = doPad ? narrDur : s.duration_s;
    // ALWAYS re-encode with DENSE keyframes (-g 30). HyperFrames seeks per-frame
    // during capture; Motion Canvas clips ship with sparse keyframes (~8s GOP),
    // which causes seek failures = blank/frozen frames in the final reel. Pad the
    // final frame to the narration duration when the clip is shorter.
    const r = spawnSync("ffmpeg", [
      "-y", "-i", src,
      ...(doPad ? ["-vf", `tpad=stop_mode=clone:stop_duration=${padSecs.toFixed(3)}`] : []),
      "-c:v", "libx264", "-preset", "fast", "-crf", "20",
      "-g", "30", "-keyint_min", "30", "-pix_fmt", "yuv420p",
      dst,
    ], { stdio: "pipe" });
    if (r.status !== 0) {
      throw new Error(`ffmpeg encode failed for scene-${s.index}: ${r.stderr?.toString().slice(-300)}`);
    }
    paddedDurations.push(finalDur);
    console.log(`[composite] scene-${s.index}: ${s.duration_s.toFixed(2)}s → ${finalDur.toFixed(2)}s (dense kf${doPad ? ", padded" : ""})`);
  }
  // Update manifest scenes' durations for downstream timing
  for (let i = 0; i < manifest.scenes.length; i++) {
    manifest.scenes[i].duration_s = paddedDurations[i];
  }
  manifest.total_duration_s = paddedDurations.reduce((a, b) => a + b, 0);
  // Use max of (padded scenes total, narration total) so audio doesn't get cut.
  totalDuration = Math.max(manifest.total_duration_s, timings.total ?? 0);

  // Copy narration
  if (await exists(narrationPath)) {
    await fs.copyFile(narrationPath, path.join(compositeDir, "narration.wav"));
  }

  // Copy music if exists
  const musicPath = path.join(outDir, "music.mp3");
  const hasMusic = await exists(musicPath);
  if (hasMusic) {
    await fs.copyFile(musicPath, path.join(compositeDir, "music.mp3"));
  }

  // Build HTML + CSS
  const captionStripHtml = buildCaptionStrip(timings);
  const indexHtml = buildIndexHtml({
    slug,
    totalDuration,
    scenes: manifest.scenes,
    hasMusic,
    captionStripHtml,
    eyebrow,
    brandMark,
    format,
  });

  await fs.writeFile(path.join(compositeDir, "index.html"), indexHtml);
  await fs.writeFile(path.join(compositeDir, "styles.css"), buildStylesCss(format));

  // HyperFrames project files
  await fs.writeFile(path.join(compositeDir, "hyperframes.json"), JSON.stringify({
    "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
    "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
    "paths": { "blocks": "compositions", "components": "compositions/components", "assets": "assets" }
  }, null, 2));

  await fs.writeFile(path.join(compositeDir, "package.json"), JSON.stringify({
    name: `${slug}-composite`,
    private: true,
    type: "module",
  }, null, 2));

  console.log(`[composite] wrote composite/ for ${slug} (${totalDuration.toFixed(1)}s, ${manifest.scenes.length} scenes)`);

  // Render to reel.mp4
  const reelPath = path.join(outDir, "reel.mp4");
  await runHyperframes(compositeDir, reelPath);

  const stat = await fs.stat(reelPath);
  console.log(`[composite] DONE → ${reelPath} (${(stat.size / 1e6).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error(`\n[composite] FAILED — ${e.message ?? e}`);
  process.exit(1);
});
