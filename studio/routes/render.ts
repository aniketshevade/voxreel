import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { spawn, type Subprocess } from "bun";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "../..");

export const renderRoutes = new Hono();

let activeJob: { slug: string; proc: Subprocess } | null = null;

renderRoutes.post("/:slug", async (c) => {
  const slug = c.req.param("slug");

  if (activeJob) {
    return c.html(`<div class="render-msg error">A render is already running (${activeJob.slug}). Wait for it to finish.</div>`, 409);
  }

  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);
  try {
    await fs.access(scriptPath);
  } catch {
    return c.html(`<div class="render-msg error">Script not found: ${slug}</div>`, 404);
  }

  const proc = spawn({
    cmd: ["bun", "run", "make.ts", slug, "--studio"],
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });

  activeJob = { slug, proc };

  proc.exited.then(() => {
    if (activeJob?.slug === slug) activeJob = null;
  });

  return c.html(`
    <div class="render-progress" hx-ext="sse" sse-connect="/render/${slug}/progress" sse-swap="message" hx-swap="innerHTML">
      <div class="render-msg">Starting render for <strong>${slug}</strong>…</div>
    </div>
  `);
});

renderRoutes.get("/:slug/progress", (c) => {
  const slug = c.req.param("slug");

  return streamSSE(c, async (stream) => {
    const job = activeJob;
    if (!job || job.slug !== slug) {
      await stream.writeSSE({ data: `<div class="render-msg">No active render for ${slug}.</div>` });
      return;
    }

    const reader = job.proc.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const ev = JSON.parse(line) as { stage: number; name: string; status: string; error?: string };
            const icon = ev.status === "done" ? "✓" : ev.status === "running" ? "⏳" : ev.status === "skipped" ? "—" : "✗";
            const cls = ev.status === "error" ? "error" : ev.status === "done" ? "done" : "";
            const msg = ev.error ? ` — ${ev.error}` : "";
            await stream.writeSSE({
              data: `<div class="render-step ${cls}">${icon} Stage ${ev.stage}: ${ev.name} <span class="status">${ev.status}</span>${msg}</div>`,
            });
          } catch {}
        }
      }
    } catch {}

    const exitCode = await job.proc.exited;
    if (exitCode === 0) {
      await stream.writeSSE({
        data: `<div class="render-msg done">✓ Render complete! <a href="/preview/${slug}">Preview →</a></div>`,
      });
    } else {
      await stream.writeSSE({
        data: `<div class="render-msg error">✗ Render failed (exit ${exitCode})</div>`,
      });
    }
  });
});

renderRoutes.post("/:slug/upload", async (c) => {
  const slug = c.req.param("slug");
  const body = await c.req.parseBody({ all: true });
  const files = Array.isArray(body.files) ? body.files : body.files ? [body.files] : [];

  const assetsDir = path.join(ROOT, "assets", "library", slug);
  await fs.mkdir(assetsDir, { recursive: true });

  for (const file of files) {
    if (file instanceof File) {
      const buf = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(path.join(assetsDir, file.name), buf);
    }
  }

  return c.json({ uploaded: files.length });
});
