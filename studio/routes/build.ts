/**
 * Scene-by-scene video builder.
 *
 * Writes a normal `scripts/<slug>.md` — the same file the CLI consumes. The
 * builder is a front end for that format, never a parallel one, so anything
 * made here stays editable by hand and vice versa.
 */

import { Hono } from "hono";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import {
  loadPrimitives,
  parseList,
  listPlaceholder,
  ACCENTS,
  type Primitive,
  type FieldSpec,
} from "../lib/primitives.ts";
import { layout } from "../views/layout.ts";

const MOODS = ["thoughtful", "reflective", "tense", "uplifting", "curious"];

function esc(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

/** One form control for a primitive field. */
function fieldControl(f: FieldSpec, idx: number, value = ""): string {
  const name = `scene_${idx}_data_${f.key}`;
  const label = `${f.key}${f.optional ? "" : " *"}`;

  if (f.kind === "accent") {
    return `<label class="fld">${label}
      <select name="${name}">
        ${ACCENTS.map(
          (a) => `<option value="${a}"${value === a ? " selected" : ""}>${a}</option>`,
        ).join("")}
      </select></label>`;
  }

  if (f.kind === "list") {
    const cols = (f.columns ?? []).map((c) => c.key + (c.optional ? "?" : "")).join(" | ");
    return `<label class="fld wide">${label}
      <span class="fld-hint">one per line — <code>${esc(cols)}</code></span>
      <textarea name="${name}" rows="4" placeholder="${esc(listPlaceholder(f))}">${esc(value)}</textarea>
    </label>`;
  }

  if (f.kind === "number") {
    return `<label class="fld">${label}
      <input name="${name}" type="number" step="any" value="${esc(value)}" /></label>`;
  }

  const long = ["quote", "principle", "subtext", "context", "label"].includes(f.key);
  return long
    ? `<label class="fld wide">${label}
         <textarea name="${name}" rows="2">${esc(value)}</textarea></label>`
    : `<label class="fld">${label}
         <input name="${name}" value="${esc(value)}" /></label>`;
}

function primitiveFields(prims: Primitive[], name: string, idx: number): string {
  const p = prims.find((x) => x.name === name);
  if (!p) return "";
  return `<div class="prim-fields">
    <p class="prim-use">${esc(p.useWhen)}</p>
    <div class="fld-grid">${p.fields.map((f) => fieldControl(f, idx)).join("")}</div>
  </div>`;
}

function sceneBlock(prims: Primitive[], idx: number, selected = "quote-reveal"): string {
  return `
<section class="scene-card" id="scene-${idx}">
  <header class="scene-head">
    <span class="scene-num">Scene ${idx + 1}</span>
    <input class="scene-title" name="scene_${idx}_title" placeholder="Hook" />
    <button type="button" class="btn ghost tiny" onclick="removeScene(${idx})">Remove</button>
  </header>

  <label class="fld wide">Narration — this is spoken and captioned
    <textarea name="scene_${idx}_text" rows="3"
      placeholder="Two or three sentences. Write numbers as words."
      oninput="countWords(this, ${idx})"></textarea>
    <span class="wordcount" id="wc-${idx}">0 words · ~0.0s</span>
  </label>

  <label class="fld">Visual
    <select name="scene_${idx}_visual"
            hx-get="/build/fields/${idx}"
            hx-target="#fields-${idx}"
            hx-swap="innerHTML"
            hx-include="this">
      ${prims
        .map(
          (p) =>
            `<option value="${p.name}"${p.name === selected ? " selected" : ""}>${p.name}</option>`,
        )
        .join("")}
    </select>
  </label>

  <div id="fields-${idx}">${primitiveFields(prims, selected, idx)}</div>
</section>`;
}

async function listVoices(root: string): Promise<string[]> {
  try {
    return (await fs.readdir(path.join(root, "voices")))
      .filter((f) => f.endsWith("-reference.wav"))
      .map((f) => f.replace(/-reference\.wav$/, ""));
  } catch {
    return [];
  }
}

export function buildRoutes(app: Hono, ROOT: string) {
  app.get("/build", async (c) => {
    const prims = await loadPrimitives(ROOT);
    const voices = await listVoices(ROOT);

    return c.html(
      layout(
        "Build",
        `<h1>New video</h1>
<p class="lede">Each scene pairs narration with one visual. Keep a scene to a single
   idea — if it runs past about twenty-five seconds, it is two scenes.</p>

${
  voices.length === 0
    ? `<div class="status-banner blocked">
         <span><strong>No voice reference yet.</strong> Record one before rendering.</span>
         <a href="/voice" class="btn">Record voice →</a>
       </div>`
    : ""
}

<form id="build-form" hx-post="/build/save" hx-target="#save-result" hx-swap="innerHTML">
  <section class="card settings">
    <h2>Video</h2>
    <div class="fld-grid">
      <label class="fld">Title *
        <input name="title" required placeholder="Goodhart's Law"
               oninput="document.querySelector('[name=slug]').value =
                 this.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')" />
      </label>
      <label class="fld">Slug *
        <input name="slug" required pattern="[a-z0-9-]+" placeholder="goodharts-law" />
      </label>
      <label class="fld">Voice
        <select name="voice">
          ${voices.map((v) => `<option value="${v}">${v}</option>`).join("")}
          ${voices.length === 0 ? `<option value="">none recorded</option>` : ""}
        </select>
      </label>
      <label class="fld">Music mood
        <select name="mood">${MOODS.map((m) => `<option>${m}</option>`).join("")}</select>
      </label>
      <label class="fld">Eyebrow chip
        <input name="eyebrow" placeholder="leave empty for none" />
      </label>
      <label class="fld">Brand mark
        <input name="brand_mark" placeholder="leave empty for none" />
      </label>

      <fieldset class="fld wide inline-set">
        <legend>Format</legend>
        <label class="radio">
          <input type="radio" name="format" value="reel" checked />
          <span><strong>Reel</strong> 1080×1920 — Instagram, Shorts, TikTok</span>
        </label>
        <label class="radio">
          <input type="radio" name="format" value="youtube-longform" />
          <span><strong>YouTube</strong> 1920×1080 — quieter captions, chapter chrome</span>
        </label>
      </fieldset>

      <fieldset class="fld wide inline-set">
        <legend>Default accent <span class="fld-hint">applies to every scene; override per scene below</span></legend>
        <div class="swatches">
          ${ACCENTS.map(
            (a, i) => `<label class="swatch">
              <input type="radio" name="default_accent" value="${a}"${i === 0 ? " checked" : ""}
                     onchange="applyAccent(this.value)" />
              <span class="dot ${a}"></span><span class="sw-name">${a}</span>
            </label>`,
          ).join("")}
        </div>
      </fieldset>
    </div>
  </section>

  <div id="scenes">
    ${sceneBlock(prims, 0, "quote-reveal")}
    ${sceneBlock(prims, 1, "causal-chain")}
    ${sceneBlock(prims, 2, "principle-card")}
  </div>

  <div class="build-actions">
    <button type="button" class="btn ghost" onclick="addScene()">+ Add scene</button>
    <span class="muted" id="total-estimate"></span>
    <button class="btn primary" type="submit">Save script</button>
  </div>
</form>

<div id="save-result"></div>

<script>
let sceneCount = 3;

// Set every scene's accent at once. Scene-level selects stay editable, so this
// is a starting point rather than a lock.
function applyAccent(value) {
  document.querySelectorAll('select[name$="_data_accent"]').forEach(sel => {
    sel.value = value;
  });
}

// New scenes and freshly swapped field sets should inherit the chosen accent
// rather than silently reverting to the first option.
document.body.addEventListener('htmx:afterSwap', () => {
  const chosen = document.querySelector('input[name=default_accent]:checked');
  if (chosen) applyAccent(chosen.value);
});

async function addScene() {
  const res = await fetch('/build/scene/' + sceneCount);
  document.getElementById('scenes').insertAdjacentHTML('beforeend', await res.text());
  htmx.process(document.getElementById('scene-' + sceneCount));
  sceneCount++;
  renumber();
}

function removeScene(i) {
  const el = document.getElementById('scene-' + i);
  if (document.querySelectorAll('.scene-card').length <= 1) return;
  el.remove();
  renumber();
}

// Scene indices must stay contiguous — the server reads scene_0..scene_N-1.
function renumber() {
  document.querySelectorAll('.scene-card').forEach((card, n) => {
    card.id = 'scene-' + n;
    card.querySelector('.scene-num').textContent = 'Scene ' + (n + 1);
    card.querySelector('.btn.tiny').setAttribute('onclick', 'removeScene(' + n + ')');
    const holder = card.querySelector('[id^=fields-]');
    holder.id = 'fields-' + n;
    const sel = card.querySelector('select[name$=_visual]');
    sel.setAttribute('hx-get', '/build/fields/' + n);
    sel.setAttribute('hx-target', '#fields-' + n);
    card.querySelectorAll('[name]').forEach(el => {
      el.name = el.name.replace(/^scene_\\d+_/, 'scene_' + n + '_');
    });
    card.querySelector('.wordcount').id = 'wc-' + n;
    card.querySelector('textarea[name$=_text]')
        .setAttribute('oninput', 'countWords(this, ' + n + ')');
  });
  sceneCount = document.querySelectorAll('.scene-card').length;
  total();
}

// 130 wpm is the pace the docs recommend for explanatory narration.
function countWords(el, i) {
  const w = el.value.trim().split(/\\s+/).filter(Boolean).length;
  const secs = (w / 130) * 60;
  const wc = document.getElementById('wc-' + i);
  wc.textContent = w + ' words · ~' + secs.toFixed(1) + 's';
  wc.className = 'wordcount' + (secs > 25 ? ' over' : '');
  total();
}

function total() {
  let w = 0;
  document.querySelectorAll('textarea[name$=_text]').forEach(t => {
    w += t.value.trim().split(/\\s+/).filter(Boolean).length;
  });
  const secs = (w / 130) * 60;
  document.getElementById('total-estimate').textContent =
    w ? ('≈ ' + Math.floor(secs / 60) + 'm ' + Math.round(secs % 60) + 's total') : '';
}
</script>`,
      ),
    );
  });

  /** Fresh scene block for the "add scene" button. */
  app.get("/build/scene/:idx", async (c) => {
    const prims = await loadPrimitives(ROOT);
    return c.html(sceneBlock(prims, Number(c.req.param("idx"))));
  });

  /** Swap the data fields when the visual changes. */
  app.get("/build/fields/:idx", async (c) => {
    const prims = await loadPrimitives(ROOT);
    const idx = Number(c.req.param("idx"));
    const url = new URL(c.req.url);
    const chosen =
      url.searchParams.get(`scene_${idx}_visual`) ??
      [...url.searchParams.values()][0] ??
      "quote-reveal";
    return c.html(primitiveFields(prims, chosen, idx));
  });

  app.post("/build/save", async (c) => {
    const form = await c.req.formData();
    const get = (k: string) => String(form.get(k) ?? "").trim();

    const slug = get("slug").replace(/[^a-z0-9-]/g, "");
    const title = get("title");
    if (!slug || !title) {
      return c.html(`<p class="bad">Title and slug are both required.</p>`);
    }

    const prims = await loadPrimitives(ROOT);

    // Scene indices can be sparse after removals, so collect by prefix.
    const indices = [
      ...new Set(
        [...form.keys()]
          .map((k) => k.match(/^scene_(\d+)_/)?.[1])
          .filter((x): x is string => Boolean(x))
          .map(Number),
      ),
    ].sort((a, b) => a - b);

    const scenes: any[] = [];
    const bodies: string[] = [];

    for (const i of indices) {
      const text = get(`scene_${i}_text`);
      const visual = get(`scene_${i}_visual`);
      if (!text && !visual) continue;

      const prim = prims.find((p) => p.name === visual);
      const data: Record<string, unknown> = {};

      for (const f of prim?.fields ?? []) {
        const raw = get(`scene_${i}_data_${f.key}`);
        if (!raw) continue;
        if (f.kind === "list") data[f.key] = parseList(raw, f.columns ?? []);
        else if (f.kind === "number") data[f.key] = Number(raw);
        else data[f.key] = raw;
      }

      scenes.push({ visual, data });
      bodies.push(
        `# Scene ${scenes.length} · ${get(`scene_${i}_title`) || "Untitled"}\n\n${text}`,
      );
    }

    if (scenes.length === 0) {
      return c.html(`<p class="bad">Add at least one scene with narration.</p>`);
    }

    const frontmatter: Record<string, unknown> = {
      title,
      slug,
      mood: get("mood") || "thoughtful",
      eyebrow: get("eyebrow"),
      brand_mark: get("brand_mark"),
      scenes,
    };
    const voice = get("voice");
    if (voice) frontmatter.voice = voice;

    // Only written when it changes behaviour — the composite stage treats a
    // missing format as the vertical reel default.
    if (get("format") === "youtube-longform") {
      frontmatter.format = "youtube-longform";
    }

    const file = matter.stringify(bodies.join("\n\n"), frontmatter);
    const dest = path.join(ROOT, "scripts", `${slug}.md`);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, file, "utf8");

    const words = bodies.join(" ").split(/\s+/).filter(Boolean).length;
    const mins = Math.floor((words / 130) / 1);

    return c.html(
      `<div class="status-banner ready">
         <span><strong>Saved</strong> to <code>scripts/${slug}.md</code> —
           ${scenes.length} scenes, ~${words} words (${mins < 1 ? "under a minute" : mins + " min"}).</span>
         <a class="btn primary" href="/render/${slug}">Render →</a>
       </div>
       <p class="muted">It is a normal script file: edit it by hand any time, or re-open it here.</p>`,
    );
  });
}
