// The second version's tools with the keyboard alone. The mouse is never used here.
import { expect, type Ruler, test } from "./ruler.ts";

const live = (ruler: Ruler) => ruler.host.locator(".live");
const focused = (ruler: Ruler) =>
  ruler.host.evaluate((host) => host.shadowRoot?.activeElement?.textContent ?? "");

/** Presses Tab until the control with this text has the focus. */
async function tabTo(ruler: Ruler, text: string, exact = false) {
  for (let presses = 0; presses < 40; presses++) {
    await ruler.press("Tab");
    const found = await focused(ruler);
    if (exact ? found === text : found.startsWith(text)) return;
  }
  throw new Error(`Tab never reached ${text}`);
}

test("F-54 every tool in the bar turns on and off with Tab and Enter", async ({ ruler }) => {
  await ruler.open();
  const names = ["Row", "Element", "Box", "Line", "Crosshair", "Magnifier", "Guides", "Outlines"];
  for (const name of [...names, "Scan"]) {
    await tabTo(ruler, name, true);
    await expect(ruler.about).toContainText(name);
    await ruler.press("Enter");
    await expect(ruler.tool(name)).toHaveAttribute("aria-pressed", "true");
    if (name === "Scan" || name === "Guides") await tabTo(ruler, name, true);
    await ruler.press("Enter");
    await expect(ruler.tool(name)).toHaveAttribute("aria-pressed", "false");
  }
});

test("F-54 shortcuts say what they turned on or off", async ({ ruler }) => {
  await ruler.open();
  for (const [key, name] of [
    ["r", "Row"],
    ["x", "Crosshair"],
    ["z", "Magnifier"],
    ["o", "Outlines"],
    ["l", "Column guides"],
  ] as const) {
    await ruler.press(key);
    await expect(live(ruler)).toHaveText(`${name} on`);
    await ruler.press(key);
    await expect(live(ruler)).toHaveText(`${name} off`);
  }
  await ruler.press("w");
  await expect(live(ruler)).toContainText("off the scale");
  await ruler.press("w");
  await expect(live(ruler)).toHaveText("Scan off");
});

test("F-57 the crosshair and the magnifier follow the arrow keys", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("i", "x", "z", "ArrowRight");
  const position = ruler.host.locator("svg.drawing .coord");
  await expect(position).toHaveText(["x 641", "y 400"]);
  await ruler.press("Shift+ArrowDown");
  await expect(position).toHaveText(["x 641", "y 410"]);
  await expect(ruler.host.locator(".lens")).toBeVisible();
  expect(await ruler.host.locator(".lens").boundingBox()).toMatchObject({ x: 521, y: 290 });
  // The pointer takes over again as soon as it moves.
  await ruler.page.mouse.move(300, 200);
  await ruler.page.mouse.move(310, 210);
  await expect(position).toHaveText(["x 310", "y 210"]);
});

test("R22 a row can be selected, checked and narrowed", async ({ ruler }) => {
  await ruler.page.goto(`${ruler.origin}/row.html`);
  await ruler.open();
  // From the body: the heading, the cards, the wrapped row, its first tile.
  await ruler.press("r", "ArrowUp", "ArrowDown", "ArrowRight", "ArrowRight", "ArrowDown", "Enter");
  await expect(ruler.heading).toHaveText("4 gaps between 5 items");
  await expect(live(ruler)).toContainText("Selected 5 items");
  await ruler.check("16");
  await expect(live(ruler)).toContainText("Fail: 1 of 4 gaps is off");
  await tabTo(ruler, "All");
  await ruler.press("ArrowRight");
  await expect(ruler.card.getByRole("radio", { name: "Across" })).toBeChecked();
  await expect(ruler.card.getByRole("radio", { name: "Across" })).toBeFocused();
  await expect(ruler.verdict).toContainText("Pass: all 3 gaps");
  await ruler.press("ArrowRight");
  await expect(ruler.verdict).toContainText("Fail: 1 of 1 gap is off");
  await tabTo(ruler, "24 px down");
  await ruler.press("Enter");
  await expect(ruler.card.locator(".found button")).toHaveAttribute("aria-pressed", "true");
});

test("R26 a finding can be chosen, stepped through and hidden", async ({ ruler }) => {
  await ruler.page.goto(`${ruler.origin}/scan.html`);
  await ruler.open();
  await ruler.press("w");
  await tabTo(ruler, "13 px padding");
  await ruler.press("Enter");
  await tabTo(ruler, "›");
  await ruler.press("Enter");
  await expect(ruler.page.locator("#odd-2")).toBeInViewport();
  expect(await focused(ruler)).toBe("›");
  await tabTo(ruler, "Hide this finding");
  await ruler.press("Enter");
  await tabTo(ruler, "Show 1 hidden");
  await ruler.press("Enter");
  await expect(ruler.host.locator("[data-scan=select]")).toHaveCount(1);
  await tabTo(ruler, "Close");
  await ruler.press("Enter");
  await expect(ruler.host.getByRole("dialog", { name: "Page scan" })).toBeHidden();
});
