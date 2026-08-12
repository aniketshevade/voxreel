/**
 * Stage 7: Mix music — trim to narration duration, fade in/out, attenuate.
 *
 * Inputs:
 *   out/<slug>/music-raw.mp3    (selected by stage 6)
 *   out/<slug>/narration.wav    (for duration target)
 * Output:
 *   out/<slug>/music.mp3        (trimmed, faded, leveled)
 *
 * FFmpeg filter chain:
 *   afade in (2s)   |   afade out (3s)   |   volume -20dB
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const VOLUME_DB = -20;          // music level under narration
const FADE_IN_S = 2;
const FADE_OUT_S = 3;
const TAIL_PAD_S = 1;            // extra second past narration for fade-out overlap

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

function ffprobeDuration(file: string): number {
  const r = spawnSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    file,
  ], { encoding: "utf8" });
  return parseFloat((r.stdout || "0").trim());
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: bun run pipeline/7-mix-music.ts <slug>");
    process.exit(1);
  }

  const outDir = path.join(ROOT, "out", slug);
  const rawPath = path.join(outDir, "music-raw.mp3");
  const narrationPath = path.join(outDir, "narration.wav");
  const dst = path.join(outDir, "music.mp3");

  if (!(await exists(rawPath))) {
    throw new Error(`Missing ${rawPath}. Run pipeline/6-select-music.ts first.`);
  }
  if (!(await exists(narrationPath))) {
    throw new Error(`Missing ${narrationPath}. Run pipeline/2-narrate.py first.`);
  }

  const narrDur = ffprobeDuration(narrationPath);
  const target = narrDur + TAIL_PAD_S;
  const fadeOutStart = Math.max(0, target - FADE_OUT_S);

  console.log(`[mix] narration ${narrDur.toFixed(2)}s → music target ${target.toFixed(2)}s`);

  const r = spawnSync("ffmpeg", [
    "-y", "-i", rawPath,
    "-t", target.toFixed(3),
    "-af", `afade=t=in:st=0:d=${FADE_IN_S},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${FADE_OUT_S},volume=${VOLUME_DB}dB`,
    "-c:a", "libmp3lame", "-q:a", "4",
    dst,
  ], { stdio: "pipe" });

  if (r.status !== 0) {
    throw new Error(`ffmpeg mix failed: ${r.stderr?.toString().slice(-300)}`);
  }

  const stat = await fs.stat(dst);
  console.log(`[mix] DONE → ${dst} (${(stat.size / 1e3).toFixed(0)} KB, ${target.toFixed(2)}s, ${VOLUME_DB}dB)`);
}

main().catch((e) => {
  console.error(`[mix] FAILED — ${e.message ?? e}`);
  process.exit(1);
});
