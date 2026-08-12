/**
 * Fetch MANY Pexels images for a montage beat → motion-canvas-project/public/photos/<slug>-montage/NN.jpg
 *
 *   set -a; source .env; set +a
 *   bun run pipeline/fetch-montage.ts <slug> "subject one" "subject two" ...
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const slug = process.argv[2];
const subjects = process.argv.slice(3);
if (!slug || subjects.length === 0) {
  console.error('usage: bun run pipeline/fetch-montage.ts <slug> "subject" ["subject" ...]');
  process.exit(1);
}
const key = process.env.PEXELS_API_KEY;
if (!key) { console.error("PEXELS_API_KEY not set (run: set -a; source .env; set +a)"); process.exit(1); }

const outDir = path.join(ROOT, "motion-canvas-project", "public", "photos", `${slug}-montage`);
await fs.mkdir(outDir, { recursive: true });

for (let i = 0; i < subjects.length; i++) {
  try {
    const q = encodeURIComponent(subjects[i]);
    const orient = process.env.MONTAGE_ORIENT || "portrait";
    const r = await fetch(`https://api.pexels.com/v1/search?query=${q}&per_page=5&orientation=${orient}`, {
      headers: { Authorization: key },
    });
    if (!r.ok) { console.error(`[${i + 1}] search ${r.status} "${subjects[i]}"`); continue; }
    const j: any = await r.json();
    const url = j.photos?.[0]?.src?.large2x ?? j.photos?.[0]?.src?.large ?? j.photos?.[0]?.src?.original;
    if (!url) { console.error(`[${i + 1}] no result "${subjects[i]}"`); continue; }
    const ir = await fetch(url);
    const buf = Buffer.from(await ir.arrayBuffer());
    const f = path.join(outDir, `${String(i + 1).padStart(2, "0")}.jpg`);
    await fs.writeFile(f, buf);
    console.log(`[${i + 1}] "${subjects[i]}" -> ${path.basename(f)}`);
  } catch (e: any) {
    console.error(`[${i + 1}] failed "${subjects[i]}": ${e.message}`);
  }
}
console.log(`done -> ${outDir}`);
