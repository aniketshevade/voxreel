/**
 * make.ts — one-command orchestrator
 *
 *   bun make broken-window           # builds out/broken-window/reel.mp4
 *   bun make broken-window --force   # rebuilds even if outputs exist
 *   bun make broken-window --studio  # emits JSON progress for SSE consumption
 *
 * Stages:
 *   1. python pipeline/1-narrate.py scripts/<concept>.md   → narration.wav + scenes.json
 *   2. python pipeline/2-align.py <concept>                 → timings.json
 *   3. bun run assets/fetch.ts <concept>                    → assets.json
 *   4. bun run music/pixabay.ts <concept> <mood>            → music.mp3
 *   5. bun run pipeline/3-compose.ts <concept>              → index.html + project files
 *   6. bun run pipeline/4-render.ts <concept>               → reel.mp4
 */
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

const concept = process.argv[2];
const force = process.argv.includes("--force");
const studioMode = process.argv.includes("--studio");

if (!concept) {
  console.error("usage: bun make <concept>   (e.g. bun make broken-window)");
  process.exit(1);
}

const scriptPath = path.join(ROOT, "scripts", `${concept}.md`);
const outDir = path.join(ROOT, "out", concept);

function progress(stage: number, name: string, status: "running" | "done" | "skipped" | "error", error?: string) {
  if (studioMode) {
    console.log(JSON.stringify({ stage, name, status, ...(error ? { error } : {}) }));
  }
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!studioMode) console.log(`\n$ ${cmd} ${args.join(" ")}`);
    // In studio mode: ignore child stdio entirely (parent emits its own JSON progress)
    // Otherwise: inherit so the user sees live output in their terminal
    const stdio = studioMode ? "ignore" : "inherit";
    const child = spawn(cmd, args, { stdio, cwd: ROOT, env: process.env });
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`)));
    child.on("error", reject);
  });
}

async function exists(p: string) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function isStale(target: string, sourcePath: string): Promise<boolean> {
  // returns true if target doesn't exist OR is older than sourcePath
  try {
    const [tgt, src] = await Promise.all([fs.stat(target), fs.stat(sourcePath)]);
    return src.mtimeMs > tgt.mtimeMs;
  } catch {
    return true;
  }
}

async function main() {
  await fs.access(scriptPath);
  await fs.mkdir(outDir, { recursive: true });

  const meta = matter(await fs.readFile(scriptPath, "utf8"));
  const mood = meta.data.mood ?? "thoughtful";
  const templateName = meta.data.template ?? "claim-card";

  // Validate template exists
  const templateDir = path.join(ROOT, "templates", templateName);
  if (!(await exists(templateDir))) {
    const msg = `Template "${templateName}" not found`;
    progress(0, "validate", "error", msg);
    throw new Error(msg);
  }

  // Pick python interpreter
  const venvPython = path.join(ROOT, ".venv", "bin", "python");
  const python = (await exists(venvPython)) ? venvPython : "python3";

  // Stage 1: Narrate (re-run if script is newer than narration.wav)
  const narrationPath = path.join(outDir, "narration.wav");
  const narrateStale = await isStale(narrationPath, scriptPath);
  if (force || narrateStale) {
    progress(1, "narrate", "running");
    await run(python, ["pipeline/1-narrate.py", scriptPath]);
    progress(1, "narrate", "done");
  } else {
    if (!studioMode) console.log("[skip] narration.wav up-to-date");
    progress(1, "narrate", "skipped");
  }

  // Stage 2: Align (re-run if narration.wav is newer than timings.json)
  const timingsPath = path.join(outDir, "timings.json");
  if (force || (await isStale(timingsPath, narrationPath))) {
    progress(2, "align", "running");
    await run(python, ["pipeline/2-align.py", concept]);
    progress(2, "align", "done");
  } else {
    if (!studioMode) console.log("[skip] timings.json up-to-date");
    progress(2, "align", "skipped");
  }

  // Stage 3: Fetch assets (always runs — fetch.ts handles its own caching by filename)
  progress(3, "assets", "running");
  await run("bun", ["run", "assets/fetch.ts", concept]);
  progress(3, "assets", "done");

  // Stage 4: Music (mood-keyed cache — only fetch if missing for this mood)
  if (force || !(await exists(path.join(outDir, "music.mp3")))) {
    progress(4, "music", "running");
    await run("bun", ["run", "music/pixabay.ts", concept, mood]);
    progress(4, "music", "done");
  } else {
    if (!studioMode) console.log("[skip] music.mp3 exists");
    progress(4, "music", "skipped");
  }

  // Stage 5: Compose (always — quick, depends on script + assets + timings)
  progress(5, "compose", "running");
  await run("bun", ["run", "pipeline/3-compose.ts", concept]);
  progress(5, "compose", "done");

  // Stage 6: Render
  progress(6, "render", "running");
  await run("bun", ["run", "pipeline/4-render.ts", concept]);
  progress(6, "render", "done");

  // Stage 7: Archive — copy reel.mp4 to a timestamped version so previous renders aren't overwritten
  const reelPath = path.join(outDir, "reel.mp4");
  if (await exists(reelPath)) {
    const ts = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
    const archivedPath = path.join(outDir, `reel-${ts}.mp4`);
    await fs.copyFile(reelPath, archivedPath);
    if (!studioMode) console.log(`[archive] saved as ${path.basename(archivedPath)}`);
    progress(7, "archive", "done");
  }

  if (!studioMode) console.log(`\n✓ done — ${reelPath}`);
}

main().catch((e) => {
  if (studioMode) {
    console.log(JSON.stringify({ stage: 0, name: "pipeline", status: "error", error: e.message ?? String(e) }));
  } else {
    console.error(`\n✗ ${e.message ?? e}`);
  }
  process.exit(1);
});
