/**
 * Stage 6: Select background music for a reel.
 *
 * Reads mood from scripts/<slug>.md frontmatter. Resolution priority:
 *   1. Local cache: music/library/<mood>.mp3
 *   2. Pixabay API search (if PIXABAY_API_KEY set + key not placeholder)
 *   3. Fallback: any .mp3 in music/library/
 *
 * Output:
 *   out/<slug>/music-raw.mp3      (selected track, untrimmed)
 *   out/<slug>/music-meta.json    (selection metadata)
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const MOOD_QUERIES: Record<string, string> = {
  reflective:  "ambient piano soft reflective",
  curious:     "ambient curious electronic soft",
  urgent:      "ambient tension cinematic dark",
  hopeful:     "ambient hopeful warm uplifting soft",
  analytical:  "ambient minimal electronic neutral",
  playful:     "ambient playful light quirky soft",
  // V2 legacy aliases
  thoughtful:  "ambient piano calm",
  serious:     "documentary cinematic minimal",
};

async function exists(p: string): Promise<boolean> {
  try { await fs.access(p); return true; } catch { return false; }
}

async function findFallback(libDir: string): Promise<string | null> {
  try {
    const files = await fs.readdir(libDir);
    const mp3 = files.find((f) => f.endsWith(".mp3"));
    return mp3 ? path.join(libDir, mp3) : null;
  } catch {
    return null;
  }
}

async function pixabayFetch(mood: string, libDir: string): Promise<string | null> {
  const apiKey = process.env.PIXABAY_API_KEY;
  if (!apiKey || apiKey === "your_pixabay_key_here") return null;
  const query = MOOD_QUERIES[mood] ?? mood;
  console.log(`[music] querying Pixabay for "${query}"…`);
  try {
    const url = `https://pixabay.com/api/music/?key=${apiKey}&q=${encodeURIComponent(query)}&per_page=5`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as { hits?: Array<{ audio?: string; name?: string }> };
    const hit = data.hits?.[0];
    if (!hit?.audio) return null;
    const dst = path.join(libDir, `${mood}.mp3`);
    const audio = await fetch(hit.audio);
    if (!audio.ok) return null;
    await fs.writeFile(dst, Buffer.from(await audio.arrayBuffer()));
    console.log(`[music] cached "${hit.name}" → ${dst}`);
    return dst;
  } catch (e: any) {
    console.warn(`[music] pixabay error: ${e.message}`);
    return null;
  }
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("usage: bun run pipeline/6-select-music.ts <slug>");
    process.exit(1);
  }

  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);
  const script = matter(await fs.readFile(scriptPath, "utf8"));
  const mood = ((script.data.mood as string) ?? "reflective").toLowerCase();
  console.log(`[music] mood: ${mood}`);

  const libDir = path.join(ROOT, "music", "library");
  await fs.mkdir(libDir, { recursive: true });
  const outDir = path.join(ROOT, "out", slug);
  await fs.mkdir(outDir, { recursive: true });

  // Resolution
  const cached = path.join(libDir, `${mood}.mp3`);
  let source: "local" | "pixabay" | "fallback" = "local";
  let track: string;

  if (await exists(cached)) {
    track = cached;
    console.log(`[music] cache hit: ${cached}`);
  } else {
    const pxb = await pixabayFetch(mood, libDir);
    if (pxb) {
      track = pxb;
      source = "pixabay";
    } else {
      const fb = await findFallback(libDir);
      if (!fb) {
        throw new Error(`No music available. Drop an .mp3 in ${libDir}/`);
      }
      track = fb;
      source = "fallback";
      console.log(`[music] fallback: ${path.basename(track)}`);
    }
  }

  const dst = path.join(outDir, "music-raw.mp3");
  await fs.copyFile(track, dst);

  await fs.writeFile(path.join(outDir, "music-meta.json"), JSON.stringify({
    source,
    mood,
    filename: path.basename(track),
  }, null, 2));

  console.log(`[music] wrote ${dst} (${source})`);
}

main().catch((e) => {
  console.error(`[music] FAILED — ${e.message ?? e}`);
  process.exit(1);
});
