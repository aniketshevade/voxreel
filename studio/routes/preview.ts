import { Hono } from "hono";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { layout } from "../views/layout.ts";

const ROOT = path.resolve(import.meta.dir, "../..");

export const previewRoutes = new Hono();

previewRoutes.get("/:slug", async (c) => {
  const slug = c.req.param("slug");
  const outDir = path.join(ROOT, "out", slug);
  const versionParam = c.req.query("v");
  const mp4Name = versionParam ? `reel-${versionParam}.mp4` : "reel.mp4";
  const mp4 = path.join(outDir, mp4Name);

  try {
    await fs.access(mp4);
  } catch {
    return c.text(`No rendered video found at ${mp4Name}.`, 404);
  }

  const stat = await fs.stat(mp4);
  const sizeMB = (stat.size / 1e6).toFixed(1);

  let title = slug;
  try {
    const content = await fs.readFile(path.join(ROOT, "scripts", `${slug}.md`), "utf8");
    title = matter(content).data.title ?? slug;
  } catch {}

  // List all archived renders, newest first
  let history: Array<{ name: string; size: string; v: string; current: boolean }> = [];
  try {
    const files = await fs.readdir(outDir);
    const archives = files.filter((f) => /^reel-.*\.mp4$/.test(f)).sort().reverse();
    for (const f of archives) {
      const s = await fs.stat(path.join(outDir, f));
      const v = f.replace(/^reel-/, "").replace(/\.mp4$/, "");
      history.push({
        name: f,
        size: (s.size / 1e6).toFixed(1) + " MB",
        v,
        current: f === mp4Name,
      });
    }
  } catch {}

  const historyHtml = history.length === 0 ? "" : `
    <div class="history">
      <h3>Render History</h3>
      <ul>
        ${history.map((h) => `
          <li class="${h.current ? "current" : ""}">
            <a href="/preview/${slug}?v=${h.v}">${h.v}</a>
            <span class="size">${h.size}</span>
            ${h.current ? '<span class="badge badge-green">viewing</span>' : ""}
          </li>
        `).join("")}
      </ul>
    </div>
  `;

  const body = `
    <h1>Preview: ${title}</h1>
    <p class="preview-current">Showing: <code>${mp4Name}</code> (${sizeMB} MB) ${versionParam ? `<a href="/preview/${slug}">→ latest</a>` : ""}</p>
    <div class="preview-container">
      <video controls autoplay muted class="preview-video">
        <source src="/out/${slug}/${mp4Name}" type="video/mp4" />
      </video>
      <div class="preview-meta">
        <button hx-post="/caption/${slug}" hx-target="#caption-output" hx-swap="innerHTML">Generate Caption</button>
        ${historyHtml}
      </div>
    </div>
    <div id="caption-output"></div>
    <p><a href="/edit/${slug}">← Back to editor</a></p>
  `;

  return c.html(layout(`Preview ${slug}`, body));
});
