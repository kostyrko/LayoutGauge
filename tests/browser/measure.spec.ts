import { expect, test } from "./ruler.ts";

test("R01 measures a gap in both directions", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.heading).toHaveText("16 px across");
  await ruler.press("n");
  await ruler.pick("#gap-b", "#gap-a");
  await expect(ruler.heading).toHaveText("16 px across");
});

test("B can be changed without picking A again, and pointing previews the distance", async ({
  ruler,
}) => {
  await ruler.open();
  await ruler.pick("#gap-a");
  await ruler.point("#gap-b");
  await expect(ruler.tag).toContainText("16 px across");
  await ruler.pick("#gap-b");
  // The card covers the next element, so hide it for a moment.
  await ruler.press("h");
  await ruler.pick("#diagonal");
  await ruler.press("h");
  await expect(ruler.heading).toHaveText("Diagonal: two distances");
});

test("R03 describes touching and overlapping elements in words", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#touch-b");
  await expect(ruler.heading).toHaveText("Touching, one above the other");
  await ruler.pick("#gap-b");
  await ruler.page.evaluate(() => document.body.classList.add("overlap"));
  await expect(ruler.heading).toHaveText("Overlapping: 4 px across, 40 px down");
  await ruler.check("0");
  await expect(ruler.verdict).toHaveText(
    "Fail: the elements overlap There is no gap, expected 0 px",
  );
});

test("a wrong pick can be seen and changed while the other element stays", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#touch-b");
  await expect(ruler.card).toContainText("There is no gap between A and B.");
  await expect(ruler.card.locator(".picked").first()).toContainText("div#gap-a 80 × 40");
  await expect(ruler.host.locator("svg .line.distance")).toHaveCount(1);

  await ruler.card.getByRole("button", { name: "Change B" }).click();
  await expect(ruler.hint).toHaveText("Click the new element B, or press Esc to keep the old one.");
  await ruler.pick("#gap-b");
  await expect(ruler.heading).toHaveText("16 px across");

  await ruler.card.getByRole("button", { name: "Change A" }).click();
  await expect(ruler.card).toHaveCount(0);
  await ruler.point("#gap-a");
  await expect(ruler.tag).toContainText("16 px across");
  await ruler.pick("#gap-b");
  await expect(ruler.hint).toHaveText("That is already element B. Choose a different one.");
  await ruler.press("Escape");
  await expect(ruler.card.locator(".picked").first()).toContainText("div#gap-a");

  // The keyboard starts from the old element: its next sibling is B, so go to the parent.
  await ruler.card.getByRole("button", { name: "Change A" }).focus();
  await ruler.press("Enter", "ArrowUp", "ArrowUp", "Enter");
  await expect(ruler.card.locator(".picked").first()).not.toContainText("div#gap-a");
  await expect(ruler.card.locator(".picked").last()).toContainText("div#gap-b");
});

test("R04 lines stay on the elements while the page and a container scroll", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#scroll-a", "#scroll-b");
  await expect(ruler.heading).toHaveText("16 px down");
  await ruler.point("#scroll-a");
  await ruler.page.mouse.wheel(0, 20);
  await expect
    .poll(() => ruler.page.evaluate(() => document.querySelector("#scroller")?.scrollTop))
    .toBe(20);
  await ruler.page.evaluate(() => scrollTo(0, 50));

  const outline = ruler.host.locator("svg .line.a");
  await expect
    .poll(async () => Number(await outline.getAttribute("y")))
    .toBeCloseTo((await ruler.page.locator("#scroll-a").boundingBox())?.y ?? Number.NaN, 0);
  await expect(ruler.heading).toHaveText("16 px down");
});

test("R04 device pixel ratio does not change the number", async ({ ruler, context }) => {
  const cdp = await context.newCDPSession(ruler.page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.heading).toHaveText("16 px across");
});

test("R06 follows a page change and updates the verdict", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.check("16");
  await expect(ruler.verdict).toHaveText("Pass Measured 16 px, expected 16 px");
  await ruler.page.evaluate(() => document.body.classList.add("changed"));
  await expect(ruler.verdict).toHaveText("Fail: 4 px too large Measured 20 px, expected 16 px");
});

test("F-10 says when an element is hidden or removed", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.page.evaluate(() => {
    (document.querySelector("#gap-b") as HTMLElement).style.display = "none";
  });
  await expect(ruler.heading).toHaveText("Element B is hidden now, so it has no size.");
  await ruler.page.evaluate(() => document.querySelector("#gap-b")?.remove());
  await expect(ruler.heading).toHaveText("Element B is no longer on the page.");
  await expect(ruler.target).toBeHidden();
  await ruler.press("h");
  await ruler.pick("#diagonal");
  await ruler.press("h");
  await expect(ruler.heading).toHaveText("Diagonal: two distances");
});

test("R07 shows and checks the four inner distances", async ({ ruler }) => {
  await ruler.open();
  // The point is outside the inner element.
  await ruler.page.mouse.click(600, 130);
  await ruler.pick("#inner");
  await expect(ruler.heading).toHaveText("B is inside A");
  await ruler.check("12");
  await expect(ruler.verdict).toHaveText("Choose which distance to check.");
  await ruler.card.getByRole("radio", { name: "Top 12" }).click();
  await expect(ruler.verdict).toHaveText("Pass Measured 12 px, expected 12 px");
});

test("R08 passes a fractional gap that Chromium rounds", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#fraction-a", "#fraction-b");
  await expect(ruler.heading).toHaveText("15.89 px across");
  await ruler.check("16+-0,1");
  await expect(ruler.verdict).toHaveText("Pass Measured 15.89 px, expected 16±0.1 px");
});

test("R09 explains which box was measured", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("e");
  await ruler.pick("#link");
  await expect(ruler.card).toContainText("The link's own box was measured.");
  await ruler.pick("#rotated");
  await expect(ruler.card).toContainText("141.42 × 141.42 px");
  await expect(ruler.card).toContainText("It is rotated");
});

test("R15 picks disabled buttons, even without pointer events", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#disabled", "#see-through");
  await expect(ruler.heading).toHaveText("16 px across");
  await expect(ruler.card).toContainText("button#see-through");
});

test("F-08 arrow keys walk the tree, and the keyboard alone can measure", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#inner");
  await expect(ruler.hint).toContainText("Click the second element");
  await ruler.press("ArrowUp");
  await expect(ruler.host.locator(".badge.a")).toBeVisible();
  await ruler.press("ArrowDown", "Escape");

  // From the body to the first child, then to its sibling.
  await ruler.page.mouse.move(1270, 700);
  await ruler.press("ArrowDown", "ArrowDown", "Enter", "Enter", "ArrowRight", "Enter");
  await expect(ruler.heading).toHaveText("16 px across");
  await ruler.check("16");
  await expect(ruler.verdict).toHaveText("Pass Measured 16 px, expected 16 px");
});

test("F-07 Alt shows a quick distance from the selected element", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("e");
  await ruler.pick("#gap-a");
  await ruler.page.keyboard.down("Alt");
  await ruler.point("#gap-b");
  await expect(ruler.tag).toContainText("16 px across");
  await ruler.page.keyboard.up("Alt");
  await expect(ruler.tag).not.toContainText("across");
});

for (const zoom of [0.8, 1.25, 2]) {
  test(`browser zoom at ${zoom * 100}% does not change numbers or verdicts`, async ({
    ruler,
    context,
  }) => {
    const [worker] = context.serviceWorkers();
    await worker?.evaluate(async (factor) => {
      const [tab] = await chrome.tabs.query({ active: true });
      await chrome.tabs.setZoom(tab?.id ?? 0, factor);
    }, zoom);
    await expect.poll(() => ruler.page.evaluate(() => devicePixelRatio)).toBeCloseTo(zoom, 1);
    await ruler.open();
    // Playwright's mouse works in window pixels, so select with the keyboard.
    await ruler.press("ArrowDown", "ArrowDown", "Enter", "Enter", "ArrowRight", "Enter");
    await expect(ruler.heading).toHaveText("16 px across");
    await ruler.check("16");
    await expect(ruler.verdict).toHaveText("Pass Measured 16 px, expected 16 px");
    const line = ruler.host.locator("svg .line.distance");
    expect(Number(await line.getAttribute("x1"))).toBeCloseTo(180, 1);
    expect(Number(await line.getAttribute("x2"))).toBeCloseTo(196, 1);
  });
}
