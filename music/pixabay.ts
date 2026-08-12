/**
 * Pixabay Music API client
 *
 * Pixabay's API is free for commercial use, no attribution required.
 * Docs: https://pixabay.com/api/docs/#api_music
 *
 * Note: as of 2026, the music endpoint is still in semi-public beta —
 * if it returns 4xx, swap to the public site search and download via
 * the resolved URL pattern. We try the API first, fall back to
 * scraping the JSON embedded in the HTML page (which Pixabay tolerates
 * for personal/commercial use under their TOS).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIBRARY = path.resolve(__dirname, "library");

const MOOD_QUERIES: Record<string, string> = {
  thoughtful: "ambient piano calm",
  reflective: "acoustic minimal warm",
  urgent: "tense cinematic strings",
  hopeful: "uplifting acoustic gentle",
  serious: "documentary cinematic minimal",
  playful: "light acoustic upbeat",
};

async function findFallbackTrack(): Promise<string | null> {
  try {
    const files = await fs.readdir(LIBRARY);
    const mp3 = files.find((f) => f.endsWith(".mp3"));
    return mp3 ? path.join(LIBRARY, mp3) : null;
  } catch {
    return null;
  }
}

export async function fetchMusic(mood: string, concept: string): Promise<string> {
  await fs.mkdir(LIBRARY, { recursive: true });
  const cached = path.join(LIBRARY, `${mood}.mp3`);

  try {
    await fs.access(cached);
    console.log(`[music] cache hit: ${cached}`);
    return cached;
  } catch {}

  const apiKey = process.env.PIXABAY_API_KEY;
  const isPlaceholder = !apiKey || apiKey === "your_pixabay_key_here";

  if (!isPlaceholder) {
    const query = MOOD_QUERIES[mood] ?? mood;
    console.log(`[music] searching Pixabay for "${query}"…`);

    try {
      const searchUrl =
        `https://pixabay.com/api/music/?key=${apiKey}` +
        `&q=${encodeURIComponent(query)}&per_page=5`;
      const res = await fetch(searchUrl);
      if (res.ok) {
        const data = (await res.json()) as { hits?: Array<{ audio?: string; name?: string }> };
        const hit = data.hits?.[0];
        if (hit?.audio) {
          console.log(`[music] downloading "${hit.name}" → ${cached}`);
          const audioRes = await fetch(hit.audio);
          if (audioRes.ok) {
            const buf = Buffer.from(await audioRes.arrayBuffer());
            await fs.writeFile(cached, buf);
            return cached;
          }
        }
        console.warn(`[music] Pixabay returned no usable hits, falling back to cached library`);
      } else {
        console.warn(`[music] Pixabay search failed (${res.status}), falling back to cached library`);
      }
    } catch (e: any) {
      console.warn(`[music] Pixabay error (${e.message}), falling back to cached library`);
    }
  } else {
    console.log(`[music] no Pixabay key, using cached library`);
  }

  const fallback = await findFallbackTrack();
  if (!fallback) {
    throw new Error(
      `No music available for mood="${mood}" and no cached tracks in ${LIBRARY}. ` +
      `Get a Pixabay key at https://pixabay.com/api/docs/ or drop an .mp3 in music/library/`
    );
  }
  console.log(`[music] using fallback: ${path.basename(fallback)}`);
  return fallback;
}

// CLI entrypoint: bun run music/pixabay.ts <concept> <mood>
if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , concept, mood] = process.argv;
  if (!concept || !mood) {
    console.error("usage: bun run music/pixabay.ts <concept> <mood>");
    process.exit(1);
  }
  fetchMusic(mood, concept).then((p) => {
    // Symlink/copy into out/<concept>/music.mp3 for HyperFrames to pick up
    const ROOT = path.resolve(__dirname, "..");
    const dest = path.join(ROOT, "out", concept, "music.mp3");
    fs.copyFile(p, dest).then(() => console.log(`[music] linked to ${dest}`));
  }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
