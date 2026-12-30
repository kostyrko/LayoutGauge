// Draws the icons. Run with `node scripts/icons.ts` after changing the drawing.
// Two blocks and the distance between them, in the colours of Auth Token Lab and 2FA Chest.
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const TILE = "#082637";
const BLOCK = "#52e0e6";
const DISTANCE = "#f5b33c";
// Keeps the dark tile visible on a dark toolbar.
const EDGE = "#9aa0a6";

const drawing = (edge: string) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${TILE}"/>
  <rect x=".75" y=".75" width="30.5" height="30.5" rx="6.25" stroke="${edge}" stroke-width="1.5" fill="none"/>
  <rect x="4" y="9" width="7" height="14" rx="1.5" fill="${BLOCK}"/>
  <rect x="21" y="9" width="7" height="14" rx="1.5" fill="${BLOCK}"/>
  <path d="M12 16h8M13 13v6M19 13v6" stroke="${DISTANCE}" stroke-width="2.4" fill="none"/>
</svg>`;

// Drawn on whole pixels, because the large drawing blurs at this size.
const smallDrawing = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
  <rect width="16" height="16" rx="3.5" fill="${TILE}"/>
  <rect x=".5" y=".5" width="15" height="15" rx="3" stroke="${EDGE}" fill="none"/>
  <rect x="2" y="4" width="3" height="8" fill="${BLOCK}"/>
  <rect x="11" y="4" width="3" height="8" fill="${BLOCK}"/>
  <path d="M6 6h1v1h2V6h1v4H9V9H7v1H6z" fill="${DISTANCE}"/>
</svg>`;

const icons = [
  { file: "public/icons/16.png", size: 16, svg: smallDrawing },
  { file: "public/icons/32.png", size: 32, svg: drawing(EDGE) },
  { file: "public/icons/48.png", size: 48, svg: drawing(EDGE) },
  // The Chrome Web Store asks for 96 px of artwork inside 128 px, and a glow instead of an edge.
  {
    file: "public/icons/128.png",
    size: 128,
    svg: drawing("none"),
    margin: 16,
    filter: "drop-shadow(0 0 2px rgb(255 255 255 / 65%))",
  },
  // The website shows the icon small, so it has no margin there.
  { file: "site/icon.png", size: 128, svg: drawing(EDGE) },
];

const browser = await chromium.launch();
for (const { file, size, svg, margin = 0, filter = "none" } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>body{margin:${margin}px}svg{display:block;width:${size - 2 * margin}px;filter:${filter}}</style>${svg}`,
  );
  await page.screenshot({
    path: resolve(import.meta.dirname, "..", file),
    omitBackground: true,
  });
}
await browser.close();
