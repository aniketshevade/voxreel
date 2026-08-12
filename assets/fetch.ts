/**
 * Asset fetcher — routes asset hints to free image sources, caches locally.
 *
 *   bun run assets/fetch.ts <concept>
 *
 * Reads `assets:` from scripts/<concept>.md frontmatter, fetches each,
 * writes manifest to out/<concept>/assets.json.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

interface AssetHint {
  type: "photo" | "portrait" | "icon" | "illustration" | "gif" | "animation" | "data-anim";
  subject: string;
  style?: string;
  slug?: string;     // for animation type — picks a specific Lottie from the library
  chart?: string;    // for data-anim type
  data?: number[];   // for data-anim type
}

interface FetchedAsset {
  scene: string;
  path: string;
  type?: string;        // mirrors AssetHint.type for the manifest
  source: string;
  attribution: string;
  origin?: "explicit" | "auto";  // how the hint was derived
}

type SearchFn = (query: string, opts?: { orientation?: string }) => Promise<Array<{ url: string; attribution: string }>>;

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40);
}

async function getSearchFn(source: string): Promise<SearchFn> {
  const mod = await import(`./sources/${source}.ts`);
  return mod.search;
}

async function fetchAndCache(
  url: string,
  dest: string,
): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
}

async function fetchAsset(
  scene: string,
  hint: AssetHint,
  concept: string,
  cacheDir: string,
  implicitDropTaken: { value: boolean } = { value: false },
): Promise<FetchedAsset> {
  const ext = hint.type === "icon" || hint.type === "illustration" ? "svg"
            : hint.type === "gif" ? "gif"
            : hint.type === "animation" ? "json"
            : hint.type === "data-anim" ? "svg"
            : "jpg";
  const filename = `${scene}-${hint.type}-${slugify(hint.subject)}.${ext}`;
  const cached = path.join(cacheDir, filename);

  // Override resolution (priority order):
  //   1. Explicit per-scene file named `${scene}-user-*` — always overrides
  //      this scene only.
  //   2. Implicit user-dropped file (anything not matching the auto-fetched
  //      pattern) — applies to ONE scene only across the whole concept,
  //      typically the first scene processed. Tracked via implicitDropTaken
  //      ref so subsequent scenes get auto-fetched images.
  const AUTO_PATTERN = /^s\d+-(photo|portrait|illustration|icon|gif|animation|data-anim)-/;
  try {
    const files = await fs.readdir(cacheDir);
    const explicitOverride = files.find((f) => f.startsWith(`${scene}-user-`));
    if (explicitOverride) {
      console.log(`[assets] ${scene}: user override (explicit) → ${explicitOverride}`);
      return { scene, path: explicitOverride, type: hint.type, source: "user", attribution: "User provided" };
    }
    if (!implicitDropTaken.value) {
      const userDropped = files.find((f) => !AUTO_PATTERN.test(f) && !f.startsWith("."));
      if (userDropped) {
        implicitDropTaken.value = true;
        console.log(`[assets] ${scene}: user override (implicit, claimed by first scene) → ${userDropped}`);
        return { scene, path: userDropped, type: hint.type, source: "user", attribution: "User provided" };
      }
    }
  } catch {}

  // Check cache (auto-fetched filename)
  try {
    await fs.access(cached);
    console.log(`[assets] ${scene}: cache hit → ${filename}`);
    return { scene, path: filename, type: hint.type, source: "cache", attribution: "" };
  } catch {}

  // Route by type
  const sources: string[] = [];
  switch (hint.type) {
    case "photo":
      sources.push("pexels", "unsplash", "wikimedia");
      break;
    case "portrait":
      sources.push("wikimedia", "smithsonian", "pexels");
      break;
    case "illustration":
      sources.push("iconify", "wikimedia");
      break;
    case "icon":
      sources.push("iconify");
      break;
    case "gif":
      sources.push("tenor");
      break;
    case "animation":
      // Lottie source not yet implemented — fall through to photo as a stop-gap
      sources.push("pexels");
      break;
    case "data-anim":
      // Generated inline at compose time — return empty for now
      console.warn(`[assets] ${scene}: type=data-anim not yet implemented, skipping`);
      return { scene, path: "", type: hint.type, source: "none", attribution: "" };
  }

  for (const source of sources) {
    try {
      const search = await getSearchFn(source);
      const results = await search(hint.subject, { orientation: "portrait" });
      if (results.length > 0) {
        const pick = results[0];
        console.log(`[assets] ${scene}: fetching from ${source} → ${filename}`);
        await fetchAndCache(pick.url, cached);
        return { scene, path: filename, type: hint.type, source, attribution: pick.attribution };
      }
    } catch (e: any) {
      console.warn(`[assets] ${scene}: ${source} failed (${e.message}), trying next…`);
    }
  }

  console.warn(`[assets] ${scene}: no results from any source for "${hint.subject}"`);
  return { scene, path: "", type: hint.type, source: "none", attribution: "" };
}

/* ────────────────────────────────────────────────────────────────────
   Auto-derive: when a scene has no explicit `assets:` hint, derive one
   from the scene's text in scenes.json.
   ──────────────────────────────────────────────────────────────────── */

const STOP_WORDS = new Set([
  "the","a","an","and","or","but","of","to","in","on","at","for","with","by","is","are","was","were","be","been","being",
  "this","that","these","those","it","its","they","them","their","you","your","we","our","i","me","my","he","she","his","her",
  "as","if","so","not","no","do","does","did","have","has","had","will","would","can","could","should","may","might","must",
  "from","up","down","out","over","under","about","into","through","than","then","when","where","what","which","who","why","how",
  "all","any","both","each","few","more","most","other","some","such","only","own","same","just","also","very","one","two","three",
]);

interface SceneInput { id: string; title: string; text: string; }

/**
 * Extract a search-friendly subject from a scene's body (NOT title).
 *
 * Generic scene titles like "Quote", "Legacy", "Evidence", "Implication" are
 * useless as image search queries — Pexels returns literal-string matches
 * (e.g. "Legacy" → a hotel called "Legacy Ottoman"). We instead pull content
 * words from the scene body, prioritizing proper nouns and the first concrete
 * noun phrase.
 */
function extractSubject(scene: SceneInput): string {
  const text = scene.text || "";

  // 1. Prefer multi-word proper noun phrases (likely names of people/places)
  const properMatch = text.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/);
  if (properMatch) return properMatch[1];

  // 2. Pull content words from the body (NOT the title), in order of appearance.
  //    Skip stop-words, articles, pronouns, and very short words.
  const bodyWords = text
    .split(/\s+/)
    .map((w) => w.replace(/[^\w'-]/g, "").toLowerCase())
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w));
  if (bodyWords.length >= 3) {
    return bodyWords.slice(0, 4).join(" ");
  }

  // 3. Fall back to the title only if the body yields nothing
  const titleWords = scene.title
    .split(/\s+/)
    .map((w) => w.toLowerCase().replace(/[^\w]/g, ""))
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  if (titleWords.length > 0) return titleWords.slice(0, 3).join(" ");

  // 4. Last resort: first sentence of the body
  const firstSent = text.split(/[.!?]/)[0].trim();
  return firstSent.split(/\s+/).slice(0, 4).join(" ");
}

/**
 * Heuristic to pick a visual type for a scene that doesn't declare one.
 *
 * Rules (in order):
 *   - Title scene (s1) → fallback (no asset, gradient + scene title).
 *   - Scene mentions a known proper noun for a person → portrait.
 *   - Scene contains numbers / percentages / a `data:` block → data-anim.
 *   - Scene mentions a process verb ("causes","leads to","enables","drives") → animation.
 *   - Otherwise → photo.
 */
function deriveType(
  scene: SceneInput,
  subject: string,
): AssetHint["type"] {
  if (scene.id === "s1") {
    // Special-case: most title scenes look better as a gradient fallback,
    // but if the subject is clearly a person (capitalized two-word name),
    // a portrait works.
    if (/^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(subject)) return "portrait";
    return "photo";
  }
  // Two-capitalized-word phrase → likely a person's name
  if (/^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(subject)) return "portrait";
  // Data signals
  if (/\b\d{1,3}\s*(%|percent)\b/i.test(scene.text)) return "data-anim";
  if (/\b\d{4}\b.*\b(billion|million|trillion)\b/i.test(scene.text)) return "data-anim";
  // Process / mechanism verbs → animation (Lottie illustrating motion)
  if (/\b(causes|leads to|drives|enables|happens when|creates|produces|results in)\b/i.test(scene.text)) {
    return "animation";
  }
  return "photo";
}

async function autoDeriveHints(
  concept: string,
  outDir: string,
  declared: Record<string, AssetHint>,
): Promise<Record<string, AssetHint & { _origin: "explicit" | "auto" }>> {
  const merged: Record<string, AssetHint & { _origin: "explicit" | "auto" }> = {};
  // Pass through what was declared
  for (const [k, v] of Object.entries(declared)) {
    merged[k] = { ...v, _origin: "explicit" };
  }

  // Read scenes.json from out/
  const scenesPath = path.join(outDir, "scenes.json");
  let scenes: SceneInput[] = [];
  try {
    const raw = JSON.parse(await fs.readFile(scenesPath, "utf8"));
    scenes = (raw.scenes ?? []) as SceneInput[];
  } catch {
    // No scenes.json yet (first run) — can't auto-derive. The compose stage
    // will just see fallback gradients for those scenes.
    return merged;
  }

  for (const scene of scenes) {
    if (merged[scene.id]) continue;  // already declared
    const subject = extractSubject(scene);
    if (!subject) continue;
    const type = deriveType(scene, subject);
    merged[scene.id] = { type, subject, _origin: "auto" };
    console.log(`[assets] ${scene.id}: auto-derived → type=${type} subject="${subject}"`);
  }

  // Mix-enforcement: if all scenes resolve to the same type, promote a
  // middle scene to animation so every reel has at least one animated beat.
  const types = new Set(Object.values(merged).map((h) => h.type));
  if (types.size === 1 && [...types][0] === "photo") {
    for (const sid of ["s3", "s2", "s4"]) {
      if (merged[sid] && merged[sid]._origin === "auto") {
        merged[sid].type = "animation";
        console.log(`[assets] ${sid}: promoted to animation (mix-enforcement)`);
        break;
      }
    }
  }

  return merged;
}

async function main() {
  const concept = process.argv[2];
  if (!concept) {
    console.error("usage: bun run assets/fetch.ts <concept>");
    process.exit(1);
  }

  const scriptPath = path.join(ROOT, "scripts", `${concept}.md`);
  const script = matter(await fs.readFile(scriptPath, "utf8"));
  const declared = (script.data.assets ?? {}) as Record<string, AssetHint>;

  const cacheDir = path.join(ROOT, "assets", "library", concept);
  const outDir = path.join(ROOT, "out", concept);
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.mkdir(outDir, { recursive: true });

  // Merge declared hints with auto-derived ones for any scenes without hints.
  const merged = await autoDeriveHints(concept, outDir, declared);

  if (Object.keys(merged).length === 0) {
    console.log("[assets] no scenes / no hints — skipping");
    return;
  }

  const manifest: FetchedAsset[] = [];

  for (const [scene, hint] of Object.entries(merged)) {
    const { _origin, ...cleanHint } = hint;
    const result = await fetchAsset(scene, cleanHint, concept, cacheDir, _origin);
    result.origin = _origin;
    manifest.push(result);
  }

  await fs.writeFile(path.join(outDir, "assets.json"), JSON.stringify(manifest, null, 2));
  console.log(`[assets] wrote manifest (${manifest.length} assets)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
}

export { fetchAsset, type AssetHint, type FetchedAsset };
