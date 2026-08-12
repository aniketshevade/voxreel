/**
 * Stage 4: HyperFrames render
 *
 * Invokes the HyperFrames CLI on out/<concept>/composition.html
 * and produces out/<concept>/reel.mp4 at 1080x1920, 30fps, MP4 with audio.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function main() {
  const concept = process.argv[2];
  if (!concept) {
    console.error("usage: bun run pipeline/4-render.ts <concept>");
    process.exit(1);
  }

  const outDir = path.join(ROOT, "out", concept);
  const indexHtml = path.join(outDir, "index.html");
  const output = path.join(outDir, "reel.mp4");

  await fs.access(indexHtml);

  // HyperFrames render takes the project DIR as positional arg
  const args = [
    "hyperframes", "render", outDir,
    "--output", output,
    "--fps", "30",
    "--quality", "high",
    "--format", "mp4",
  ];

  console.log(`[render] npx ${args.join(" ")}`);
  await new Promise<void>((resolve, reject) => {
    const child = spawn("npx", args, { stdio: "inherit", cwd: ROOT });
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`hyperframes exited ${code}`)));
    child.on("error", reject);
  });

  const stat = await fs.stat(output);
  console.log(`[render] wrote ${output} (${(stat.size / 1e6).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
