import { Hono } from "hono";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { layout } from "../views/layout.ts";

const ROOT = path.resolve(import.meta.dir, "../..");

export const scriptsRoutes = new Hono();

async function getScriptStatus(slug: string): Promise<"rendered" | "narrated" | "draft"> {
  const outDir = path.join(ROOT, "out", slug);
  try {
    await fs.access(path.join(outDir, "reel.mp4"));
    return "rendered";
  } catch {}
  try {
    await fs.access(path.join(outDir, "narration.wav"));
    return "narrated";
  } catch {}
  return "draft";
}

scriptsRoutes.get("/", async (c) => {
  const scriptsDir = path.join(ROOT, "scripts");
  let files: string[] = [];
  try {
    files = (await fs.readdir(scriptsDir)).filter((f) => f.endsWith(".md")).sort();
  } catch {}

  const rows: string[] = [];
  for (const f of files) {
    const slug = f.replace(".md", "");
    const content = await fs.readFile(path.join(scriptsDir, f), "utf8");
    const { data } = matter(content);
    const status = await getScriptStatus(slug);
    const statusClass = status === "rendered" ? "badge-green" : status === "narrated" ? "badge-yellow" : "badge-gray";

    rows.push(`
      <tr>
        <td><a href="/edit/${slug}">${data.title ?? slug}</a></td>
        <td><code>${data.template ?? "—"}</code></td>
        <td><code>${data.mood ?? "—"}</code></td>
        <td><span class="badge ${statusClass}">${status}</span></td>
        <td class="actions">
          <a href="/edit/${slug}">Edit</a>
          <button hx-post="/render/${slug}" hx-swap="innerHTML" hx-target="#status-${slug}">Render</button>
          ${status === "rendered" ? `<a href="/preview/${slug}">Preview</a>` : ""}
        </td>
      </tr>
    `);
  }

  const body = `
    <h1>Scripts</h1>
    ${files.length === 0 ? '<p class="empty">No scripts yet. <a href="/new">Create one</a>.</p>' : `
    <table>
      <thead><tr><th>Title</th><th>Template</th><th>Mood</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`}
  `;

  return c.html(layout("Scripts", body));
});

scriptsRoutes.get("/new", (c) => {
  const sample = `---
title: My Reel
concept: my-reel
mood: thoughtful
template: claim-card
voice: my-voice
assets:
  s1: { type: photo,        subject: "evocative subject for the hook" }
  s2: { type: photo,        subject: "subject for setup scene" }
  s3: { type: illustration, subject: "abstract concept for evidence" }
  s4: { type: photo,        subject: "subject for counter scene" }
  s5: { type: photo,        subject: "subject for resolution" }
slots:
  eyebrow: "Series Name · No. 01"
  outro_brand: ""
---

# Scene 1 · Hook

Open with the provocative question or counter-intuitive claim.

# Scene 2 · Setup

Two or three sentences of context. What's the problem?

# Scene 3 · Evidence

The data, the proof, the example. Concrete and specific.

# Scene 4 · Counter

The steelman of the opposing view. Acknowledge the strongest objection.

# Scene 5 · Resolution

The takeaway. The principle this illustrates.`;
  const body = `
    <h1>New Script</h1>
    <div class="form-hint">
      <p><strong>Templates:</strong></p>
      <ul>
        <li><code>claim-card</code> — falsifiable claim with evidence/counter/resolution</li>
        <li><code>figure-spotlight</code> — historical figure or thinker profile</li>
        <li><code>mechanism</code> — causal "X causes Y" explainer (planned)</li>
      </ul>
      <p><strong>Asset types:</strong> <code>photo</code>, <code>portrait</code>, <code>illustration</code> (SVG, can be animated), <code>animation</code> (Lottie, planned).</p>
      <p>Each scene MUST start with <code># Scene N · ...</code> header. Slug must be lowercase letters, digits, and hyphens only.</p>
    </div>
    <form method="POST" action="/new">
      <label for="slug">Slug</label>
      <input type="text" name="slug" id="slug" required pattern="[a-z0-9\\-]+" placeholder="concept-name" />
      <label for="content">Markdown (frontmatter + scenes)</label>
      <textarea name="content" id="content" rows="36">${sample}</textarea>
      <button type="submit">Create</button>
    </form>
  `;
  return c.html(layout("New Script", body));
});

scriptsRoutes.post("/new", async (c) => {
  const form = await c.req.parseBody();
  const slug = String(form.slug).trim();
  const content = String(form.content);

  if (!slug || !content) return c.text("slug and content required", 400);

  const dest = path.join(ROOT, "scripts", `${slug}.md`);
  await fs.mkdir(path.join(ROOT, "scripts"), { recursive: true });
  await fs.writeFile(dest, content);

  return c.redirect(`/edit/${slug}`);
});

scriptsRoutes.get("/edit/:slug", async (c) => {
  const slug = c.req.param("slug");
  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);

  let content: string;
  try {
    content = await fs.readFile(scriptPath, "utf8");
  } catch {
    return c.text("Script not found", 404);
  }

  const { data } = matter(content);
  const status = await getScriptStatus(slug);

  // Check for cached assets
  let assetList = "";
  const assetsDir = path.join(ROOT, "assets", "library", slug);
  try {
    const files = await fs.readdir(assetsDir);
    if (files.length > 0) {
      const items = files.map((f) => {
        const ext = path.extname(f).toLowerCase();
        const isImage = [".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp"].includes(ext);
        return `<div class="asset-item">
          ${isImage ? `<img src="/out/${slug}/${f}" alt="${f}" onerror="this.style.display='none'" />` : ""}
          <span>${f}</span>
        </div>`;
      }).join("");
      assetList = `<div class="asset-carousel"><h3>Cached Assets</h3>${items}</div>`;
    }
  } catch {}

  const body = `
    <div class="editor-layout">
      <div class="editor-main">
        <h1>Edit: ${data.title ?? slug}</h1>
        <div class="editor-meta">
          <span class="badge ${status === "rendered" ? "badge-green" : status === "narrated" ? "badge-yellow" : "badge-gray"}">${status}</span>
          <code>${data.template ?? "—"}</code>
          <code>${data.mood ?? "—"}</code>
        </div>
        <form method="POST" action="/save/${slug}">
          <textarea name="content" rows="35">${escapeHtml(content)}</textarea>
          <div class="editor-actions">
            <button type="submit">Save</button>
            <button type="button" hx-post="/render/${slug}" hx-target="#render-status" hx-swap="innerHTML">Render</button>
            ${status === "rendered" ? `<a href="/preview/${slug}" class="btn">Preview</a>` : ""}
          </div>
        </form>
        <div id="render-status"></div>
      </div>
      <div class="editor-sidebar">
        ${assetList}
        <div class="drop-zone" id="drop-zone">
          <p>Drop images here to override auto-fetched assets</p>
          <input type="file" id="asset-upload" accept="image/*" multiple style="display:none" />
        </div>
      </div>
    </div>
    <script>
      const dropZone = document.getElementById('drop-zone');
      const upload = document.getElementById('asset-upload');
      dropZone.addEventListener('click', () => upload.click());
      dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
      dropZone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        const files = e.dataTransfer.files;
        const form = new FormData();
        for (const f of files) form.append('files', f);
        await fetch('/render/${slug}/upload', { method: 'POST', body: form });
        location.reload();
      });
      upload.addEventListener('change', async () => {
        const form = new FormData();
        for (const f of upload.files) form.append('files', f);
        await fetch('/render/${slug}/upload', { method: 'POST', body: form });
        location.reload();
      });
    </script>
  `;

  return c.html(layout(`Edit ${slug}`, body));
});

scriptsRoutes.post("/save/:slug", async (c) => {
  const slug = c.req.param("slug");
  const form = await c.req.parseBody();
  const content = String(form.content);
  await fs.writeFile(path.join(ROOT, "scripts", `${slug}.md`), content);
  return c.redirect(`/edit/${slug}`);
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
