import { readFile } from "node:fs/promises";
import { parseChecks } from "../../src/core/saved-check.ts";
import { expect, type Ruler, test } from "./ruler.ts";

const openOn = async (ruler: Ruler, page: string) => {
  await ruler.page.goto(`${ruler.origin}/${page}`);
  await ruler.open();
};
const found = (ruler: Ruler) => ruler.card.locator(".found button");
const scanPanel = (ruler: Ruler) => ruler.host.getByRole("dialog", { name: "Page scan" });

test("R22 one click selects a row, and one target finds the gap that is off", async ({ ruler }) => {
  await openOn(ruler, "row.html");
  await ruler.tool("Row").click();
  await ruler.point("#third h2 + p");
  await expect(ruler.tag).toHaveText("5 × li");
  await ruler.pick("#third h2 + p");
  await expect(ruler.heading).toHaveText("4 gaps between 5 items");
  await expect(ruler.card).toContainText("16 px × 3, 20 px");
  await ruler.check("16");
  await expect(ruler.verdict).toContainText("Fail: 1 of 4 gaps is off");
  await expect(found(ruler)).toHaveCount(1);
  await expect(found(ruler)).toContainText("20 px across, 4 px too large");
  await expect(found(ruler)).toContainText("Gap 3, item 3 to item 4");
  await expect(ruler.host.locator("svg.drawing text.off")).toHaveText("✕ 20");
  await expect(ruler.host.locator("svg.drawing text.right")).toHaveCount(3);

  await found(ruler).click();
  await expect(found(ruler)).toHaveAttribute("aria-pressed", "true");
  await found(ruler).click();
  await expect(found(ruler)).toHaveAttribute("aria-pressed", "false");

  await ruler.press("Shift+C");
  const copied = await ruler.readClipboard();
  expect(copied).toContain("- Gap 3, item 3 to item 4: 20 px across, +4 px");
  expect(copied).toContain("From: #third");
  expect(copied).not.toMatch(/Private|127\.0\.0\.1/);

  // The result follows the page.
  await ruler.page.evaluate(() => {
    (document.querySelector("#fourth") as HTMLElement).style.margin = "0";
  });
  await expect(ruler.verdict).toContainText("Pass: all 4 gaps");
});

test("R22 a wrapped row has gaps in both directions", async ({ ruler }) => {
  await openOn(ruler, "row.html");
  await ruler.press("r");
  await ruler.pick("#tile-2");
  await expect(ruler.heading).toHaveText("4 gaps between 5 items");
  await ruler.check("16");
  await expect(found(ruler)).toHaveCount(1);
  await expect(found(ruler)).toContainText("24 px down, 8 px too large");
  await expect(found(ruler)).toContainText("line 1 to line 2");
  await ruler.card.getByRole("radio", { name: "Across" }).click();
  await expect(ruler.verdict).toContainText("Pass: all 3 gaps");
  await ruler.press("m");
  await expect(ruler.verdict).toContainText("Fail: 1 of 1 gap is off");
});

test("arrow keys change to a larger or smaller row, and Row can be turned off", async ({
  ruler,
}) => {
  await openOn(ruler, "row.html");
  await ruler.press("r");
  await ruler.pick("#third h2 + p");
  await ruler.press("ArrowDown");
  await expect(ruler.heading).toHaveText("2 gaps between 3 items");
  await ruler.press("ArrowUp");
  await expect(ruler.heading).toHaveText("4 gaps between 5 items");
  await ruler.press("Escape");
  await expect(ruler.card).toHaveCount(0);
  await ruler.press("r");
  await expect(ruler.tool("Row")).toHaveAttribute("aria-pressed", "false");
  await expect(ruler.host.locator("svg.drawing > *")).toHaveCount(0);
});

test("R24 a screenshot near the edge holds the lines and the result", async ({ ruler }) => {
  await ruler.page.evaluate(() => {
    for (const [id, left] of [
      ["gap-a", 1100],
      ["gap-b", 1199.5],
    ] as const) {
      const style = (document.getElementById(id) as HTMLElement).style;
      style.left = `${left}px`;
      style.top = "740px";
    }
  });
  await ruler.open();
  await ruler.press("h");
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.press("h");
  await ruler.check("16±1");
  await expect(ruler.verdict).toContainText("Fail: 3.5 px too large");
  const download = ruler.page.waitForEvent("download");
  await ruler.card.getByRole("button", { name: "Screenshot" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^layoutgauge-\d{4}-\d\d-\d\d-\d{6}\.png$/);
  await expect(ruler.hint).toContainText("check it for private data");
  await expect(ruler.tool("Gap")).toBeVisible();
  const picture = await readFile(await file.path());
  await test.info().attach("screenshot", { body: picture, contentType: "image/png" });

  // What was on screen for the picture: the card inside the window, without its controls.
  const shown = await ruler.host.evaluate(async (host) => {
    const root = host.shadowRoot?.querySelector(".root");
    root?.classList.add("shooting");
    const card = root?.querySelector<HTMLElement>(".card:not([hidden])");
    const box = card?.getBoundingClientRect();
    const text = card?.innerText ?? "";
    root?.classList.remove("shooting");
    return { text, inside: !!box && box.top >= 0 && box.right <= innerWidth };
  });
  expect(shown.inside).toBe(true);
  expect(shown.text).toMatch(/19\.5[\s\S]+Fail: 3\.5 px too large[\s\S]+expected 16±1 px/);
  expect(shown.text).not.toMatch(/Copy|Change/);
  // The picture has the red of the verdict and the pink of the line.
  const colours = await ruler.page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d");
      context?.drawImage(image, 0, 0);
      const { data } = context?.getImageData(0, 0, image.width, image.height) ?? { data: [] };
      const seen = new Set<string>();
      for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      return ["179,38,30", "194,24,91"].map((colour) => seen.has(colour));
    },
    [...picture],
  );
  expect(colours).toEqual([true, true]);
});

test("a screenshot and the magnifier can be used together", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("z");
  await ruler.pick("#gap-a", "#gap-b");
  const download = ruler.page.waitForEvent("download");
  await ruler.press("Shift+S");
  // Chrome can hang on closing while a file is still being saved.
  await (await download).path();
  await expect(ruler.tool("Magnifier")).toHaveAttribute("aria-pressed", "true");
});

test("R26 the scan lists only spacing off the scale, and shows it on the page", async ({
  ruler,
}) => {
  await openOn(ruler, "scan.html");
  await ruler.tool("Scan").click();
  const panel = scanPanel(ruler);
  await expect(panel.locator(".big")).toHaveText("1 spacing off the scale");
  const finding = panel.locator("[data-scan=select]");
  await expect(finding).toHaveCount(1);
  await expect(finding).toContainText("13 px padding, left and right");
  await expect(finding).toContainText("div.odd × 2");
  await expect(finding).toContainText("On the scale: 12 or 16 px");
  await expect(panel).not.toContainText(/pass|fail/i);

  await finding.click();
  await expect(ruler.page.locator("#odd-1")).toBeInViewport();
  await expect(ruler.host.locator("svg.drawing .padding")).toHaveCount(1);
  await expect(ruler.tag).toHaveText("div.odd  13 px padding");
  await expect(ruler.page.locator("#odd-2")).not.toBeInViewport();
  await panel.getByRole("button", { name: "Next element" }).click();
  await expect(ruler.page.locator("#odd-2")).toBeInViewport();
  await expect(panel).toContainText("2 of 2");
  // A second click lets go of it, like every other button.
  await finding.click();
  await expect(ruler.host.locator("svg.drawing > *")).toHaveCount(0);

  await finding.click();
  await panel.getByRole("button", { name: "Hide this finding" }).click();
  await expect(panel.locator(".big")).toHaveText("Nothing off the scale");
  await panel.getByRole("button", { name: "Show 1 hidden" }).click();
  await expect(finding).toHaveCount(1);
});

test("the scale can be changed and is remembered", async ({ ruler }) => {
  await openOn(ruler, "scan.html");
  await ruler.press("w");
  const panel = scanPanel(ruler);
  const field = panel.getByRole("textbox", { name: "Scale" });
  await field.fill("abc");
  await field.press("Enter");
  await expect(panel).toContainText("Use one number such as 4");
  await field.fill("8, 13");
  await field.press("Enter");
  // The 16 px padding, and the 1200 px margin that pushes the last block down.
  await expect(panel.locator(".big")).toHaveText("2 spacings off the scale");
  await expect(panel).toContainText("16 px padding on all sides");
  await panel.getByRole("button", { name: "Copy list" }).click();
  const copied = await ruler.readClipboard();
  expect(copied).toContain("Scale: 8, 13 px");
  expect(copied).not.toMatch(/screen readers|127\.0\.0\.1/);
  await ruler.page.reload();
  await ruler.open();
  await ruler.press("w");
  await expect(scanPanel(ruler).getByRole("textbox", { name: "Scale" })).toHaveValue("8, 13");
});

test("the scan works by keyboard, and leaves the page usable", async ({ ruler }) => {
  await openOn(ruler, "scan.html");
  await ruler.press("w", "Tab", "Tab", "Tab", "Enter");
  const finding = scanPanel(ruler).locator("[data-scan=select]");
  await expect(finding).toHaveAttribute("aria-pressed", "true");
  await expect(finding).toBeFocused();
  await ruler.press("Escape", "Escape");
  await expect(finding).toHaveAttribute("aria-pressed", "false");
  await ruler.press("w");
  await expect(scanPanel(ruler)).toBeHidden();
  await expect(ruler.host).toHaveCount(1);
  await ruler.press("w");
  await expect(ruler.hint).toContainText("Choose a finding");
  await expect(ruler.tool("Gap")).toHaveAttribute("aria-pressed", "false");
});

test("R18 a copied check loads as the same elements, axis, target and viewport", async ({
  ruler,
}) => {
  await ruler.page.goto(`${ruler.origin}/index.html?token=private#part`);
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.card.locator(".repeat")).toBeHidden();
  await ruler.press("Shift+K");
  await expect(ruler.hint).toContainText("Check the gap against a target first");
  await ruler.check("16±1");
  await expect(ruler.card).toContainText("Page path: /index.html, without the part after ? or #");
  await ruler.card.getByRole("button", { name: "Copy saved check" }).click();
  await expect(ruler.hint).toContainText("layoutgauge.json");
  const entry = await ruler.readClipboard();
  expect(entry).not.toMatch(/private|127\.0\.0\.1/);
  expect(parseChecks(`{ "version": 1, "checks": [${entry}] }`)).toEqual({
    ok: true,
    checks: [
      {
        name: "Gap: div#gap-a and div#gap-b",
        path: "/index.html",
        viewport: { width: 1280, height: 800 },
        a: '[data-testid="gap-a"]',
        b: '[data-testid="gap-b"]',
        measure: "gap-x",
        expected: 16,
        tolerance: 1,
      },
    ],
  });

  await ruler.press("Shift+P");
  await expect(ruler.hint).toContainText("Playwright");
  const copied = await ruler.readClipboard();
  expect(copied).toContain('await page.goto("/index.html");');
  expect(copied).toContain("gap-x should be 16±1 px");
  expect(copied).not.toContain("private");
});

test("an overlap can't be saved as a gap", async ({ ruler }) => {
  await ruler.page.evaluate(() => document.body.classList.add("overlap"));
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.check("16");
  await expect(ruler.verdict).toContainText("Fail: the elements overlap");
  await expect(ruler.card.locator(".repeat")).toBeHidden();
  await ruler.press("Shift+K");
  await expect(ruler.hint).toContainText("there is no gap to save");
});

test("in a small or zoomed window the scan stays above the bar", async ({ ruler }) => {
  await ruler.page.setViewportSize({ width: 360, height: 640 });
  await ruler.open();
  await ruler.press("w");
  await expect
    .poll(async () => {
      const panel = await scanPanel(ruler).boundingBox();
      const bar = await ruler.host.getByRole("toolbar").boundingBox();
      return panel && bar ? bar.y - (panel.y + panel.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
  await expect(scanPanel(ruler).getByRole("button", { name: "Copy list" })).toBeInViewport();
});
