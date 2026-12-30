// Draws the toolbar icons. Run with `node scripts/icons.ts` after changing the drawing.
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#202124"/>
  <rect x="4" y="9" width="7" height="14" rx="1.5" fill="#8ab4f8"/>
  <rect x="21" y="9" width="7" height="14" rx="1.5" fill="#fcad70"/>
  <path d="M12 16h8M13 13v6M19 13v6" stroke="#fff" stroke-width="2.4" fill="none"/>
</svg>`;

const browser = await chromium.launch();
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
  await page.screenshot({
    path: resolve(import.meta.dirname, `../public/icons/${size}.png`),
    omitBackground: true,
  });
}
await browser.close();
