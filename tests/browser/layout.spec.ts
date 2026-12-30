import { expect, test } from "./ruler.ts";

test("F-40 and F-41 show position, margins, padding and content size", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("e");
  await ruler.pick("#box-content");
  await expect(ruler.heading).toHaveText("242 × 108 px");
  await expect(ruler.card).toContainText("X, Y on page104, 401");
  await expect(ruler.card).toContainText("displayblock");
  await expect(ruler.card).toContainText("positionabsolute");
  await expect(ruler.card).not.toContainText("Margin");

  await ruler.press("s");
  await expect(ruler.card).toContainText("Margintop 1, right 2, bottom 3, left 4");
  await expect(ruler.card).toContainText("Bordertop 2, right 4, bottom 6, left 8");
  await expect(ruler.card).toContainText("Paddingtop 5, right 10, bottom 15, left 20");
  await expect(ruler.card).toContainText("Content200 × 80 px");
  await expect(ruler.card).toContainText("box-sizingcontent-box");
  expect(await ruler.host.locator("svg .content").boundingBox()).toEqual({
    x: 132,
    y: 408,
    width: 200,
    height: 80,
  });

  await ruler.pick("#box-border");
  await expect(ruler.card).toContainText("Content158 × 52 px");
  await expect(ruler.card).toContainText("box-sizingborder-box");
});

test("open sections are remembered", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("e", "s");
  await ruler.page.reload();
  await ruler.open();
  await ruler.press("e");
  await ruler.pick("#box-border");
  await expect(ruler.card).toContainText("box-sizing");
});

test("F-42 shows flex and grid details only where they apply", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("e");
  await ruler.pick("#gap-a");
  const button = ruler.card.getByRole("button", { name: "Flex and grid" });
  await expect(button).toBeHidden();

  await ruler.pick("#flex");
  // The middle of the row is the gap between the two items.
  await button.click();
  await expect(ruler.card).toContainText("Places its children");
  await expect(ruler.card).toContainText("Directionrow");
  await expect(ruler.card).toContainText("Wrappingwrap");
  await expect(ruler.card).toContainText("Gap between rows8px");
  await expect(ruler.card).toContainText("Gap between columns14px");
  await expect(ruler.card).toContainText("justify-contentcenter");
  await expect(ruler.card).toContainText(/align-itemsfl(ex|ow)-end/); // Newer Chrome says flow-end.

  await ruler.pick("#flex-1");
  await expect(ruler.card).toContainText("Placed by div#flex");
  await expect(ruler.card).toContainText("This item: flex0 1 60px");

  await ruler.pick("#grid-1");
  await expect(ruler.card).toContainText("Placed by div#grid");
  await expect(ruler.card).toContainText("Columns100px 180px");
});

test("R05 F-06 draws a box from any corner, and a straight line", async ({ ruler }) => {
  const { mouse, keyboard } = ruler.page;
  const drag = async (from: [number, number], to: [number, number]) => {
    await mouse.move(...from);
    await mouse.down();
    await mouse.move(...to, { steps: 3 });
    await mouse.up();
  };
  await ruler.open();
  await ruler.press("d");
  await drag([250, 140], [100, 60]);
  await expect(ruler.card).toContainText("Size: 150 × 80 px");
  await ruler.press("Escape");
  await expect(ruler.card).toHaveCount(0);
  await expect(ruler.host.locator("svg rect")).toHaveCount(0);

  await ruler.press("d");
  await drag([100, 100], [130, 140]);
  await expect(ruler.card).toContainText("Length: 50 px");
  await expect(ruler.card).toContainText("X change: 30 px");
  await expect(ruler.card).toContainText("Y change: 40 px");
  await keyboard.down("Shift");
  await drag([100, 100], [130, 140]);
  await keyboard.up("Shift");
  await expect(ruler.card).toContainText("X change: 0 px");
  await ruler.press("ArrowRight");
  await expect(ruler.card).toContainText("X change: 1 px");
  await ruler.press("Shift+ArrowRight");
  await expect(ruler.card).toContainText("X change: 11 px");
});

test("F-43 and F-44 guides follow the settings, per site", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("Shift+L");
  const panel = ruler.host.getByRole("dialog", { name: "Guides" });
  await panel.getByLabel("Number of columns").fill("4");
  await panel.getByLabel("Gutter, px").fill("20");
  await panel.getByLabel("Outer margins, px").fill("40");
  // (1280 - 2 × 40 - 3 × 20) / 4 = 285
  await expect(panel).toContainText("Each column is 285 px wide.");
  const column = ruler.host.locator("svg .column");
  await expect(column).toHaveCount(4);
  const last = await column.last().boundingBox();
  expect([last?.x, last?.width]).toEqual([955, 285]);

  await panel.getByLabel("Row height, px").fill("50");
  await panel.getByLabel("Baseline rows").check();
  await ruler.page.evaluate(() => scrollTo(0, 30));
  await expect(ruler.host.locator("svg .baseline")).toHaveAttribute("d", /^M0 20H1280M0 70H/);

  await ruler.page.reload();
  await ruler.open();
  await ruler.press("l");
  await expect(column).toHaveCount(4);

  await ruler.press("Shift+L");
  await panel.getByRole("button", { name: "Clear all saved settings" }).click();
  await expect(ruler.hint).toHaveText("Saved settings cleared");
  await expect(column).toHaveCount(12);
  await ruler.page.reload();
  await ruler.open();
  await ruler.press("l");
  await expect(column).toHaveCount(12);
});

test("F-45 outlines every type, and a long page stays quick", async ({ ruler }) => {
  await ruler.page.evaluate(() => {
    for (let index = 0; index < 5000; index++) {
      document.body.append(document.createElement("p"));
    }
  });
  await ruler.open();
  await ruler.press("o");
  const legend = ruler.host.getByRole("group", { name: "Outline colours" });
  for (const name of ["Containers", "Text", "Media", "Forms", "Interactive"]) {
    await expect(legend).toContainText(name);
  }
  const color = (selector: string) =>
    ruler.page.locator(selector).evaluate((element) => getComputedStyle(element).outlineColor);
  expect(await color("#gap-a")).toBe("rgb(122, 122, 122)");
  expect(await color("#paragraph")).toBe("rgb(10, 124, 255)");
  expect(await color("#frame")).toBe("rgb(160, 51, 255)");
  expect(await color("#secret")).toBe("rgb(217, 119, 6)");
  expect(await color("#link")).toBe("rgb(224, 17, 107)");
  expect(await color("#card button.one")).toBe("rgb(224, 17, 107)");

  const slowest = await ruler.page.evaluate(async () => {
    const times: number[] = [];
    let last = performance.now();
    for (let index = 0; index < 60; index++) {
      scrollBy(0, 40);
      await new Promise(requestAnimationFrame);
      times.push(performance.now() - last);
      last = performance.now();
    }
    return times.sort((a, b) => a - b)[54] ?? 0;
  });
  // Nine frames in ten within two 60 Hz frames, with room for a busy test machine.
  expect(slowest).toBeLessThan(50);

  await ruler.press("o");
  expect(await color("#gap-a")).not.toBe("rgb(122, 122, 122)");
});

test("F-54 help lists the keys and closes with Esc", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("?");
  const help = ruler.host.getByRole("dialog", { name: "LayoutProof help" });
  await expect(help).toBeVisible();
  await expect(help).toContainText("Copy the result for a ticket");
  await ruler.press("Escape");
  await expect(help).toBeHidden();
  await expect(ruler.host).toHaveCount(1);
});
