import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto("http://localhost:5180/");
await page.waitForTimeout(2000);
const links = await page.evaluate(() =>
  Array.from(document.querySelectorAll("a")).map((a) => ({
    href: a.href,
    text: (a.textContent || "").trim().slice(0, 60),
  })),
);
console.log(JSON.stringify(links, null, 2));
const url = page.url();
console.log("\ncurrent URL:", url);
await browser.close();
