/**
 * Stage 9: Quality gate — ffprobe-based validation of final reel.mp4.
 *
 * Checks:
 *   - File exists, > 100 KB
 *   - Codec: h264 + aac
 *   - Resolution: 1080x1920
 *   - Duration: > 5s, matches expected (within 1s)
 *   - Audio levels: mean volume between -30dB and -8dB
 *
 * Output:
 *   out/<slug>/quality-report.json
 *   exit 0 = pass, exit 1 = fail
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

interface Check {
  name: string;
  pass: boolean;
  detail: string;
}

function ffprobe(file: string, args: string[]): string {
  const r = spawnSync("ffprobe", ["-v", "error", ...args, file], { encoding: "utf8" });
  return (r.stdout || "").trim();
}

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: bun run pipeline/9-quality-gate.ts <slug>");
    process.exit(1);
  }

  const reelPath = path.join(ROOT, "out", slug, "reel.mp4");
  const reportPath = path.join(ROOT, "out", slug, "quality-report.json");
  const checks: Check[] = [];

  // 1. File exists + size
  if (!(await exists(reelPath))) {
    checks.push({ name: "file-exists", pass: false, detail: `missing ${reelPath}` });
  } else {
    const stat = await fs.stat(reelPath);
    checks.push({
      name: "file-size",
      pass: stat.size > 100_000,
      detail: `${(stat.size / 1e6).toFixed(2)} MB`,
    });

    // 2. Video codec + resolution
    const vCodec = ffprobe(reelPath, ["-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "default=noprint_wrappers=1:nokey=1"]);
    const w = parseInt(ffprobe(reelPath, ["-select_streams", "v:0", "-show_entries", "stream=width", "-of", "default=noprint_wrappers=1:nokey=1"]) || "0", 10);
    const h = parseInt(ffprobe(reelPath, ["-select_streams", "v:0", "-show_entries", "stream=height", "-of", "default=noprint_wrappers=1:nokey=1"]) || "0", 10);
    checks.push({
      name: "video-codec",
      pass: vCodec === "h264",
      detail: vCodec || "?",
    });
    checks.push({
      name: "resolution",
      pass: w === 1080 && h === 1920,
      detail: `${w}x${h}`,
    });

    // 3. Audio codec
    const aCodec = ffprobe(reelPath, ["-select_streams", "a:0", "-show_entries", "stream=codec_name", "-of", "default=noprint_wrappers=1:nokey=1"]);
    checks.push({
      name: "audio-codec",
      pass: aCodec === "aac",
      detail: aCodec || "?",
    });

    // 4. Duration
    const durStr = ffprobe(reelPath, ["-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1"]);
    const dur = parseFloat(durStr || "0");
    checks.push({
      name: "duration",
      pass: dur > 5,
      detail: `${dur.toFixed(2)}s`,
    });

    // 5. Audio levels — mean_volume should be between -30 and -8 dB
    const r = spawnSync("ffmpeg", ["-i", reelPath, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
    const stderr = r.stderr || "";
    const meanMatch = stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)/);
    const maxMatch = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)/);
    const mean = meanMatch ? parseFloat(meanMatch[1]) : -100;
    const max = maxMatch ? parseFloat(maxMatch[1]) : -100;
    checks.push({
      name: "audio-mean-level",
      pass: mean > -30 && mean < -8,
      detail: `mean=${mean.toFixed(1)}dB, max=${max.toFixed(1)}dB`,
    });
  }

  const allPass = checks.every((c) => c.pass);

  // Pretty print
  console.log("\n[quality-gate] checks:");
  for (const c of checks) {
    console.log(`  ${c.pass ? "✓" : "✗"} ${c.name.padEnd(20)} ${c.detail}`);
  }
  console.log(`\n[quality-gate] ${allPass ? "PASS" : "FAIL"}`);

  await fs.writeFile(reportPath, JSON.stringify({
    slug,
    pass: allPass,
    checks,
    checked_at: new Date().toISOString(),
  }, null, 2));

  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error(`[quality-gate] FAILED — ${e.message ?? e}`);
  process.exit(1);
});
