// Headless probe to discover Motion Canvas UI structure for render automation.
import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto("http://localhost:5180/");

// Wait for UI to load
await page.waitForTimeout(3000);

const title = await page.title();
console.log("title:", title);

// Find any button with "render" in label or aria-label
const buttons = await page.evaluate(() => {
  return Array.from(document.querySelectorAll("button, [role='button']")).map((el) => ({
    tag: el.tagName,
    text: (el.textContent || "").slice(0, 60).trim(),
    aria: el.getAttribute("aria-label"),
    title: el.getAttribute("title"),
    cls: el.className.slice(0, 80),
  })).filter((b) => b.text || b.aria || b.title);
});
console.log("buttons:", JSON.stringify(buttons, null, 2));

// Inspect window globals for render API
const globals = await page.evaluate(() => {
  return Object.keys(window).filter((k) =>
    /motion|render|export|player|project/i.test(k)
  );
});
console.log("relevant globals:", globals);

await browser.close();
