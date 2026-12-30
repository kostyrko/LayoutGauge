// Draws the icons. Run with `node scripts/icons.ts` after changing the drawing.
// The idea: block A, the distance and block B, in the colours the ruler uses for them.
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const blocks = (size: number, block: number, radius: number) => `
  <clipPath id="tile"><rect width="${size}" height="${size}" rx="${radius}"/></clipPath>
  <g clip-path="url(#tile)">
    <rect x="${block}" width="${size - 2 * block}" height="${size}" fill="#fff"/>
    <rect width="${block}" height="${size}" fill="#5b9bf8"/>
    <rect x="${size - block}" width="${block}" height="${size}" fill="#fb9a4b"/>
  </g>`;

const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${blocks(32, 10, 7)}
  <path d="M11.2 16h9.6M11.2 10.5v11M20.8 10.5v11" stroke="#c2185b" stroke-width="2.4" fill="none"/>
</svg>`;

// Drawn on whole pixels, because the large drawing blurs at this size.
const smallDrawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${blocks(16, 5, 3)}
  <path d="M5 5h1v2h4V5h1v6h-1V9H6v2H5z" fill="#c2185b"/>
</svg>`;

const icons = [
  { file: "public/icons/16.png", size: 16, margin: 0, svg: smallDrawing },
  { file: "public/icons/32.png", size: 32, margin: 0, svg: drawing },
  { file: "public/icons/48.png", size: 48, margin: 0, svg: drawing },
  // The Chrome Web Store asks for 96 px of artwork inside 128 px.
  { file: "public/icons/128.png", size: 128, margin: 16, svg: drawing },
  // The website shows the icon small, so it has no margin there.
  { file: "site/icon.png", size: 128, margin: 0, svg: drawing },
];

const browser = await chromium.launch();
for (const { file, size, margin, svg } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>body{margin:${margin}px}svg{display:block;width:${size - 2 * margin}px}</style>${svg}`,
  );
  await page.screenshot({
    path: resolve(import.meta.dirname, "..", file),
    omitBackground: true,
  });
}
await browser.close();
