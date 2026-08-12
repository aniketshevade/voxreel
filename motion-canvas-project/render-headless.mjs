// Headless renderer for Motion Canvas scenes.
// Drives the dev-server UI Render button via Playwright.
//
// Usage:
//   node render-headless.mjs [--out=./output] [--port=5180] [--timeout=120000]
//
// Output: MP4 written to ./output/ by Motion Canvas's @motion-canvas/ffmpeg
// exporter. The exporter names files based on project name + timestamp.

import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs/promises";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
);

const PORT = args.port ?? "5180";
const OUT_DIR = path.resolve(args.out ?? "./output");
const TIMEOUT_MS = parseInt(args.timeout ?? "180000", 10);
const PROJECT_PATH = args.project ?? "src/project-render";  // default to single-scene render project

// Headless Chromium throttles rAF when tab is not visible. We use
// headless:false (a visible window on macOS) and disable throttling flags
// so Motion Canvas's frame loop runs at full speed.
const browser = await chromium.launch({
  headless: false,
  args: [
    "--autoplay-policy=no-user-gesture-required",
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
  ],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });

// Stream page console to our log
page.on("console", (msg) => {
  const text = msg.text();
  if (/render|export|frame|ffmpeg|error|complete/i.test(text)) {
    console.log(`[page:${msg.type()}]`, text.slice(0, 200));
  }
});
page.on("pageerror", (err) => console.log("[page:error]", err.message));

const targetUrl = `http://localhost:${PORT}/${PROJECT_PATH}`;
console.log(`[render] navigating ${targetUrl}`);
await page.goto(targetUrl, { waitUntil: "networkidle" });

// Wait for UI to settle
await page.waitForTimeout(2000);

// Webfont gate: scenes typeset in Archivo Black / Inter. A silent fallback to
// Helvetica would render 40s of wrong typography, so fail fast instead.
const fontsOk = await page.evaluate(async () => {
  try {
    await Promise.all([
      document.fonts.load('400 100px "Archivo Black"'),
      document.fonts.load('700 100px "Inter"'),
      document.fonts.ready,
    ]);
    return (
      document.fonts.check('400 100px "Archivo Black"') &&
      document.fonts.check('700 100px "Inter"')
    );
  } catch {
    return false;
  }
});
if (!fontsOk) {
  console.error("[render] FAILED — webfonts (Archivo Black / Inter) did not load; check public/fonts + src/fonts.css import");
  await browser.close();
  process.exit(1);
}
console.log("[render] webfonts loaded ✓");

// Snapshot output dir before render so we can spot the new file
let before = new Set();
try {
  const files = await fs.readdir(OUT_DIR);
  before = new Set(files);
} catch {
  await fs.mkdir(OUT_DIR, { recursive: true });
}

console.log("[render] clicking Render button…");
const renderBtn = page.locator('button:has-text("Render")').first();
await renderBtn.waitFor({ state: "visible", timeout: 10000 });
await renderBtn.click();

// Snapshot UI 2s after click
await page.waitForTimeout(2000);
await page.screenshot({ path: "/tmp/mc-after-click.png", fullPage: false });
console.log("[render] post-click screenshot → /tmp/mc-after-click.png");

// Capture all logs from browser
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));

// Render is in progress. The button text changes (often to "Stop" or shows progress).
// Wait until either:
//   - a new MP4 appears in OUT_DIR
//   - timeout elapses
const start = Date.now();
let producedFile = null;
let lastSize = -1;
let stableSince = 0;
const STABLE_MS = 4000; // file size must be stable for 4s before considered done

// Watch the page's render UI for completion. Render button toggles to
// "Abort" while running and back to "Render" when done.
while (Date.now() - start < TIMEOUT_MS) {
  await page.waitForTimeout(1500);

  // Check UI state
  const uiState = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button"))
      .find((b) => /abort|render/i.test(b.textContent || ""));
    return btn ? (btn.textContent || "").trim().toLowerCase() : null;
  });

  // Check file
  let fileSize = 0;
  let fileName = null;
  try {
    const files = await fs.readdir(OUT_DIR);
    const newFiles = files.filter((f) => !before.has(f) && f.endsWith(".mp4"));
    if (newFiles.length > 0) {
      fileName = newFiles[0];
      fileSize = (await fs.stat(path.join(OUT_DIR, fileName))).size;
    }
  } catch {}

  process.stdout.write(`[${uiState ?? "?"}|${(fileSize / 1e6).toFixed(1)}M] `);

  // Done when UI says "render" again AND file size > 0 AND has been stable
  if (uiState === "render" && fileSize > 0 && fileName) {
    if (fileSize === lastSize && Date.now() - stableSince >= STABLE_MS) {
      producedFile = fileName;
      break;
    }
    if (fileSize !== lastSize) {
      lastSize = fileSize;
      stableSince = Date.now();
    }
  } else {
    // Still rendering or not started
    lastSize = fileSize;
    stableSince = Date.now();
  }
}

console.log("");
if (!producedFile) {
  console.error(`[render] FAILED — no stable MP4 in ${OUT_DIR} after ${TIMEOUT_MS / 1000}s (last size: ${(lastSize / 1e6).toFixed(1)}MB)`);
  await browser.close();
  process.exit(1);
}

const fullPath = path.join(OUT_DIR, producedFile);
const finalStat = await fs.stat(fullPath);
console.log(`[render] DONE → ${fullPath} (${(finalStat.size / 1e6).toFixed(1)} MB)`);

await browser.close();
