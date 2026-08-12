import { Hono } from "hono";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";

const ROOT = path.resolve(import.meta.dir, "../..");

export const captionRoutes = new Hono();

const DOMAIN_TAGS: Record<string, string[]> = {
  thoughtful: ["economics", "publicpolicy", "thinkdeeper"],
  reflective: ["philosophy", "wisdom", "mentalmodels"],
  serious: ["policy", "governance", "debate"],
  hopeful: ["progress", "society", "ideas"],
  urgent: ["currentaffairs", "critique", "analysis"],
  playful: ["funfacts", "learning", "curious"],
};

captionRoutes.post("/:slug", async (c) => {
  const slug = c.req.param("slug");
  const scriptPath = path.join(ROOT, "scripts", `${slug}.md`);

  let content: string;
  try {
    content = await fs.readFile(scriptPath, "utf8");
  } catch {
    return c.text("Script not found", 404);
  }

  const { data } = matter(content);
  const slots = (data.slots ?? {}) as Record<string, string>;
  const title = data.title ?? slug;
  const mood = data.mood ?? "thoughtful";
  const template = data.template ?? "";

  const hook = slots.hook_question ?? slots.lead ?? slots.descriptor ?? "";
  const tags = [...(process.env.BRAND_MARK ? [process.env.BRAND_MARK] : []), ...(DOMAIN_TAGS[mood] ?? ["learning"]), slug.replace(/-/g, "")];
  const hashtags = tags.map((t) => `#${t}`).join(" ");

  const caption = [
    title,
    "",
    hook,
    "",
    hashtags,
  ].filter(Boolean).join("\n");

  return c.html(`
    <div class="caption-output">
      <h3>Instagram Caption</h3>
      <pre class="caption-text">${caption}</pre>
      <button onclick="navigator.clipboard.writeText(this.previousElementSibling.textContent).then(() => this.textContent = 'Copied!')">
        Copy
      </button>
    </div>
  `);
});
