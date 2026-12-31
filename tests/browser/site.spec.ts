import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, type Page, test } from "@playwright/test";

const SITE = resolve(import.meta.dirname, "../../_site");
const open = (page: Page, name: string) => page.goto(`${pathToFileURL(SITE)}/${name}`);

async function pick(page: Page, ...ids: string[]) {
  for (const id of ids) {
    const box = await page.getByTestId(id).boundingBox();
    if (!box) throw new Error(`No box for ${id}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
}

test("finds the three mistakes on the home page with the real ruler", async ({ page }) => {
  await open(page, "index.html");
  await page.getByRole("button", { name: "Try the ruler on this page" }).click();
  const card = page.locator("layoutgauge-ruler .card:visible");
  await expect(page.locator("layoutgauge-ruler")).toHaveCount(1);

  await pick(page, "back", "invite");
  await page.keyboard.type("16±1");
  await page.keyboard.press("Enter");
  await expect(card).toContainText("Fail: 3.5 px too large");

  const startAgain = async () => {
    await page.keyboard.press("n");
    await expect(card).toHaveCount(0);
  };
  for (const [first, second, gap] of [
    ["row-1", "row-2", "12 px"],
    ["row-2", "row-3", "9 px"],
  ] as const) {
    await startAgain();
    await pick(page, first, second);
    await expect(card.locator(".big")).toContainText(gap);
  }

  await startAgain();
  await pick(page, "avatar", "title");
  await page.keyboard.press("a");
  await card
    .getByRole("radio", { name: "Middle" })
    .or(card.getByRole("button", { name: "Middle" }))
    .click();
  await expect(card.locator(".big")).toContainText("3 px");
});

test("starts the ruler on the guide page and closes it", async ({ page }) => {
  await open(page, "guide.html");
  await page.getByRole("button", { name: "Start the ruler" }).click();
  await expect(page.locator("layoutgauge-ruler")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("layoutgauge-ruler")).toHaveCount(0);
});

test("keeps a target that was typed before the saved settings arrived", async ({ page }) => {
  await page.addInitScript(() => {
    const local = {
      get: () => new Promise((done) => setTimeout(() => done({}), 1500)),
      set: async () => {},
    };
    Object.assign(window, { chrome: { runtime: { id: "test" }, storage: { local } } });
  });
  await open(page, "index.html");
  await page.getByRole("button", { name: "Start the ruler" }).click();
  await expect(page.locator("layoutgauge-ruler")).toHaveCount(1);
  await pick(page, "back", "invite");
  await page.keyboard.type("16±1");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1600);
  await page.keyboard.press("n");
  await expect(page.locator("layoutgauge-ruler .card:visible")).toHaveCount(0);
  await pick(page, "row-1", "row-2");
  await expect(page.locator("layoutgauge-ruler #target")).toHaveValue("16±1");
});

test("keeps guides that were changed before the saved settings arrived", async ({ page }) => {
  await page.addInitScript(() => {
    const local = {
      get: () => new Promise((done) => setTimeout(() => done({}), 1500)),
      set: async () => {},
    };
    Object.assign(window, { chrome: { runtime: { id: "test" }, storage: { local } } });
  });
  await open(page, "guide.html");
  await page.getByRole("button", { name: "Start the ruler" }).click();
  await expect(page.locator("layoutgauge-ruler")).toHaveCount(1);
  await page.keyboard.press("Shift+L");
  const count = page.locator("layoutgauge-ruler").getByLabel("Number of columns");
  await count.fill("4");
  await page.waitForTimeout(1600);
  await expect(count).toHaveValue("4");
  await expect(page.locator("layoutgauge-ruler svg .column")).toHaveCount(4);
});

test("shows how to connect an AI, with the same lines as the install page", async ({ page }) => {
  await open(page, "index.html");
  await page.getByRole("link", { name: "Connect your AI (MCP server)" }).click();
  await expect(page.locator("#ai")).toBeInViewport();
  const commands = await page.locator("#ai pre", { hasText: "mcp add" }).allTextContents();
  expect(commands).toHaveLength(2);
  await open(page, "install.html");
  for (const command of commands) await expect(page.getByRole("main")).toContainText(command);
});

test("does not offer the store before the extension is in it", async ({ page }) => {
  await open(page, "install.html");
  const main = page.getByRole("main");
  await expect(main).toContainText("LayoutGauge isn't in the Chrome Web Store yet");
  await expect(main).toContainText(
    "claude mcp add --scope user layoutgauge -- npx -y layoutgauge mcp",
  );
  await expect(main).not.toContainText("{{");
  await expect(page.locator('a[href*="chromewebstore"]')).toHaveCount(0);
  await expect(main.locator("ol")).toHaveCount(2);
  await expect(main.locator("ol").last().locator("li")).toHaveCount(7);
  // A person can stop after step 1, so it comes first and mentions no assistant.
  const headings = await main.locator("h2").allTextContents();
  expect(headings.slice(0, 2)).toEqual([
    "1. Add it to Chrome",
    "2. Connect an AI assistant (optional)",
  ]);
});

for (const width of [360, 768, 1280]) {
  test(`fits a ${width} px wide window`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const name of [
      "index.html",
      "guide.html",
      "install.html",
      "how-we-measure.html",
      "privacy.html",
    ]) {
      await open(page, name);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, name).toBe(0);
    }
  });
}

for (const [name, viewport] of [
  ["side by side", { width: 1280, height: 800 }],
  ["stacked", { width: 390, height: 1300 }],
] as const) {
  test(`gives the labelled distance after a click on the line, ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, "index.html");
    await expect(page.getByTestId("block-a")).toHaveAttribute("data-gap", "64 px");
    await page.getByRole("button", { name: "Start the ruler" }).click();
    await expect(page.locator("layoutgauge-ruler")).toHaveCount(1);

    const a = await page.getByTestId("block-a").boundingBox();
    const b = await page.getByTestId("block-b").boundingBox();
    if (!a || !b) throw new Error("Missing blocks");
    if (name === "stacked") await page.mouse.click(a.x + a.width / 2, a.y + a.height + 32);
    else await page.mouse.click(a.x + a.width + 32, a.y + a.height / 2);
    await page.mouse.click(b.x + 10, b.y + 40);
    await page.keyboard.type("65");
    await page.keyboard.press("Enter");
    await expect(page.locator("layoutgauge-ruler .verdict:visible")).toHaveText(
      "Fail: 1 px too small Measured 64 px, expected 65 px",
    );
  });
}
