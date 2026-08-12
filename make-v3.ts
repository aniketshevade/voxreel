/**
 * V3 orchestrator. Runs the 9-stage pipeline on scripts/<slug>.md.
 *
 *   bun make-v3 <slug>
 *   bun make-v3 <slug> --force        # rebuild even if outputs exist
 *   bun make-v3 <slug> --skip=2,3,4   # skip specific stage numbers
 *
 * Idempotent: a stage runs only if (a) its output is missing, or (b) its
 * input is newer than its output (mtime check).
 *
 * Prerequisite: Motion Canvas dev server on localhost:5180.
 *   (cd motion-canvas-project && npx vite --port 5180 &)
 */
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

const slug = process.argv[2];
const force = process.argv.includes("--force");
const skipArg = process.argv.find((a) => a.startsWith("--skip="));
const skipSet = new Set(
  skipArg ? skipArg.replace("--skip=", "").split(",").map((s) => parseInt(s, 10)) : [],
);

if (!slug) {
  console.error("usage: bun make-v3 <slug> [--force] [--skip=2,3,...]");
  process.exit(1);
}

const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);
const outDir = path.join(ROOT, "out", slug);

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

async function isStale(target: string, source: string): Promise<boolean> {
  try {
    const [t, s] = await Promise.all([fs.stat(target), fs.stat(source)]);
    return s.mtimeMs > t.mtimeMs;
  } catch {
    return true; // target missing
  }
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log(`\n$ ${cmd} ${args.join(" ")}`);
    const child = spawn(cmd, args, { stdio: "inherit", cwd: ROOT, env: process.env });
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`)));
    child.on("error", reject);
  });
}

async function checkDevServer(): Promise<boolean> {
  try {
    const r = await fetch("http://localhost:5180/");
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Spawn motion-canvas-project vite dev server in background, wait for ready.
 * Returns the spawned process so caller can keep it running.
 */
async function launchDevServer(): Promise<void> {
  const { spawn } = await import("node:child_process");
  console.log("[make-v3] launching Motion Canvas dev server on :5180…");
  const proc = spawn("npx", ["vite", "--port", "5180"], {
    cwd: path.join(ROOT, "motion-canvas-project"),
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  proc.unref();
  // Poll until ready
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await checkDevServer()) {
      console.log(`[make-v3] dev server ready (after ${i + 1}s)`);
      return;
    }
  }
  throw new Error("Dev server did not respond within 30s");
}

async function main() {
  await fs.access(scriptPath);
  await fs.mkdir(outDir, { recursive: true });

  const venvPython = path.join(ROOT, ".venv", "bin", "python");
  const py = (await exists(venvPython)) ? venvPython : "python3";

  // Stage 2: narrate (V3 numbering. V3 stage 1 = generate-script, manual for now)
  if (!skipSet.has(2)) {
    const narrationWav = path.join(outDir, "narration.wav");
    if (force || (await isStale(narrationWav, scriptPath))) {
      await run(py, ["pipeline/1-narrate.py", scriptPath]);
    } else {
      console.log("[skip] narration.wav up-to-date");
    }
  }

  // Stage 3: align
  if (!skipSet.has(3)) {
    const timings = path.join(outDir, "timings.json");
    const narration = path.join(outDir, "narration.wav");
    if (force || (await isStale(timings, narration))) {
      await run(py, ["pipeline/2-align.py", slug]);
    } else {
      console.log("[skip] timings.json up-to-date");
    }
  }

  // Stage 5: render-scenes — needs Motion Canvas dev server
  if (!skipSet.has(5)) {
    const manifest = path.join(outDir, "scenes", "scene-manifest.json");
    if (force || (await isStale(manifest, scriptPath))) {
      if (!(await checkDevServer())) {
        await launchDevServer();
      }
      await run("bun", ["run", "pipeline/5-render-scenes.ts", slug]);
    } else {
      console.log("[skip] scene-manifest.json up-to-date");
    }
  }

  // Stage 6: select-music
  if (!skipSet.has(6)) {
    const raw = path.join(outDir, "music-raw.mp3");
    if (force || !(await exists(raw))) {
      await run("bun", ["run", "pipeline/6-select-music.ts", slug]);
    } else {
      console.log("[skip] music-raw.mp3 exists");
    }
  }

  // Stage 7: mix-music
  if (!skipSet.has(7)) {
    const mixed = path.join(outDir, "music.mp3");
    const raw = path.join(outDir, "music-raw.mp3");
    if (force || (await isStale(mixed, raw))) {
      await run("bun", ["run", "pipeline/7-mix-music.ts", slug]);
    } else {
      console.log("[skip] music.mp3 up-to-date");
    }
  }

  // Stage 8: composite
  if (!skipSet.has(8)) {
    const reel = path.join(outDir, "reel.mp4");
    const manifest = path.join(outDir, "scenes", "scene-manifest.json");
    if (force || (await isStale(reel, manifest))) {
      await run("bun", ["run", "pipeline/8-composite.ts", slug]);
    } else {
      console.log("[skip] reel.mp4 up-to-date");
    }
  }

  // Stage 9: quality-gate (always runs, blocks on fail)
  if (!skipSet.has(9)) {
    await run("bun", ["run", "pipeline/9-quality-gate.ts", slug]);
  }

  console.log(`\n✓ V3 done — ${path.join(outDir, "reel.mp4")}`);
}

main().catch((e) => {
  console.error(`\n✗ V3 ${e.message ?? e}`);
  process.exit(1);
});
