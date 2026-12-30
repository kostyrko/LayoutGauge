// Makes the Chrome Web Store pictures from the real extension: `npm run store`.
// They are saved in store-images/, or in the folder named by STORE_IMAGES.
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, type Ruler, test } from "../../tests/browser/ruler.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = resolve(process.env.STORE_IMAGES ?? join(ROOT, "store-images"));

/** The store shows screenshots at half size, so the page is drawn 1.25 times larger: 1280 × 700. */
const PAGE = { width: 1024, height: 560, deviceScaleFactor: 1.25, mobile: false };

const NAVY = "#082637";
const TURQUOISE = "#52e0e6";
const GOLD = "#f5b33c";

const base64 = async (file: string) => (await readFile(join(ROOT, file))).toString("base64");

/** Draws HTML at an exact size. The name font is the website's. */
async function draw(page: Page, name: string, width: number, height: number, html: string) {
  const font = await base64(
    "node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2",
  );
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>
    @font-face { font-family: Archivo; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; font-stretch: 62% 125%; }
    * { box-sizing: border-box; }
    body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${NAVY}; color: #fff; font-family: Archivo; font-weight: 700; font-stretch: 112%; }
  </style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await mkdir(OUT, { recursive: true });
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}

async function screenshot(
  ruler: Ruler,
  name: string,
  headline: string,
  steps: () => Promise<void>,
  css = "",
) {
  const { page } = ruler;
  const html = await readFile(join(import.meta.dirname, "demo.html"), "utf8");
  await page.route("**/store", (route) =>
    route.fulfill({ contentType: "text/html", body: html.replace("</style>", `${css}</style>`) }),
  );
  await page.setViewportSize({ width: PAGE.width, height: PAGE.height });
  await page.goto(`${ruler.origin}/store`);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", PAGE);
  await ruler.open();
  await steps();
  await page.waitForTimeout(400);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });

  const canvas = await page.context().newPage();
  await draw(
    canvas,
    name,
    1280,
    800,
    `<header style="height:100px;display:flex;align-items:center;gap:20px;padding:0 40px;font-size:38px;letter-spacing:-.01em;white-space:nowrap">
       <img src="data:image/png;base64,${await base64("site/icon.png")}" width="56" height="56" alt="">${headline}
     </header>
     <img src="data:image/png;base64,${data}" style="display:block;width:1280px;height:700px" alt="">`,
  );
}

/** Each picture shows only what it is about, with room for the ruler's own card. */
const INVITE_ONLY = "body { padding: 96px 0 0 150px; } .plans { display: none; }";
const PLANS_ONLY = "body { padding: 136px 0 0 48px; } .invite { display: none; }";

const BACK = '[data-testid="back"]';
const NEXT = '[data-testid="next"]';

test("a failed check", ({ ruler }) =>
  screenshot(
    ruler,
    "screenshot-1-check",
    "Exact numbers from the browser. No script to write.",
    async () => {
      await ruler.pick(BACK, NEXT);
      await ruler.check("16±1");
      await expect(ruler.verdict).toContainText("Fail: 3.5 px too large");
    },
    INVITE_ONLY,
  ));

test("a passed check", ({ ruler }) =>
  screenshot(
    ruler,
    "screenshot-2-pass",
    "Same rules and a clear result, every time",
    async () => {
      await ruler.pick(BACK, NEXT);
      await ruler.check("16±1");
      await expect(ruler.verdict).toContainText("Pass");
    },
    `${INVITE_ONLY} .actions { gap: 16px; }`,
  ));

test("a row", ({ ruler }) =>
  screenshot(
    ruler,
    "screenshot-3-row",
    "Check every gap in a row at once",
    async () => {
      await ruler.tool("Row").click();
      await ruler.pick('[data-testid="solo"]');
      await ruler.check("16");
      await expect(ruler.verdict).toContainText("Fail: 1 of 3 gaps is off");
    },
    PLANS_ONLY,
  ));

test("a page scan", ({ ruler }) =>
  screenshot(ruler, "screenshot-4-scan", "Find spacing that doesn’t fit your scale", async () => {
    await ruler.tool("Scan").click();
    await ruler.host.locator("[data-scan='select']", { hasText: "19.5 px" }).click();
  }));

test("margins and padding", ({ ruler }) =>
  screenshot(
    ruler,
    "screenshot-5-element",
    "See any element’s size, margins and padding",
    async () => {
      await ruler.press("e");
      await ruler.page.mouse.move(160, 110);
      await ruler.page.mouse.down();
      await ruler.page.mouse.up();
      await ruler.press("s");
    },
    INVITE_ONLY,
  ));

/** The icon's idea, filling the picture: two blocks and the exact distance between them. */
function promo(width: number, height: number, gap: number) {
  const edge = (width - gap) / 2;
  const top = height * 0.17;
  const tall = height * 0.42;
  const line = height * 0.028;
  const cap = height * 0.2;
  const block = `position:absolute;top:${top}px;width:${edge + 40}px;height:${tall}px;background:${TURQUOISE};border-radius:${height * 0.06}px`;
  const gold = `position:absolute;background:${GOLD}`;
  const middle = top + tall / 2;
  const inset = height * 0.035;
  const label = height * 0.15;
  return `
    <div style="${block};left:-40px"></div><div style="${block};right:-40px"></div>
    <div style="${gold};left:${edge + inset}px;right:${edge + inset}px;top:${middle - line / 2}px;height:${line}px"></div>
    <div style="${gold};left:${edge + inset}px;width:${line}px;top:${middle - cap / 2}px;height:${cap}px"></div>
    <div style="${gold};right:${edge + inset}px;width:${line}px;top:${middle - cap / 2}px;height:${cap}px"></div>
    <div style="position:absolute;left:0;right:0;top:${middle}px;text-align:center"><span style="display:inline-block;transform:translateY(-50%);background:${NAVY};color:${GOLD};padding:0 ${height * 0.035}px;font-size:${label}px;line-height:1.1">16 px</span></div>
    <div style="position:absolute;left:0;right:0;bottom:${height * 0.12}px;text-align:center;font-size:${height * 0.17}px;line-height:1;letter-spacing:-.02em">LayoutGauge</div>`;
}

test("promo images", async ({ context }) => {
  const page = await context.newPage();
  await draw(page, "promo-small-440x280", 440, 280, promo(440, 280, 236));
  await draw(page, "promo-large-1400x560", 1400, 560, promo(1400, 560, 620));
});
