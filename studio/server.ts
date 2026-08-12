import { Hono } from "hono";
import path from "node:path";
import fs from "node:fs";
import { scriptsRoutes } from "./routes/scripts.ts";
import { renderRoutes } from "./routes/render.ts";
import { previewRoutes } from "./routes/preview.ts";
import { captionRoutes } from "./routes/caption.ts";

const ROOT = path.resolve(import.meta.dir, "..");

const MIME: Record<string, string> = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const app = new Hono();

app.get("/static/*", (c) => {
  const rel = c.req.path.replace("/static/", "");
  const file = path.join(ROOT, "studio", "public", rel);
  try {
    const data = fs.readFileSync(file);
    const ext = path.extname(file);
    return new Response(data, { headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" } });
  } catch {
    return c.text("Not found", 404);
  }
});

app.get("/out/*", (c) => {
  const rel = c.req.path.replace("/out/", "");
  const file = path.join(ROOT, "out", rel);
  try {
    const data = fs.readFileSync(file);
    const ext = path.extname(file);
    return new Response(data, { headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" } });
  } catch {
    return c.text("Not found", 404);
  }
});

app.route("/", scriptsRoutes);
app.route("/render", renderRoutes);
app.route("/preview", previewRoutes);
app.route("/caption", captionRoutes);

console.log("voxreel studio → http://localhost:3000");

export default {
  port: 3000,
  idleTimeout: 0,
  fetch: app.fetch,
};
