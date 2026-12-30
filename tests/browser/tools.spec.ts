import { expect, type Ruler, test } from "./ruler.ts";

const isOn = (ruler: Ruler, name: string, on: boolean) =>
  expect(ruler.tool(name)).toHaveAttribute("aria-pressed", String(on));

test("a second click on a tool turns it off and gives the page back", async ({ ruler }) => {
  await ruler.open();
  await isOn(ruler, "Gap", true);
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.card).toBeVisible();
  await ruler.tool("Gap").click();
  await isOn(ruler, "Gap", false);
  await expect(ruler.card).toHaveCount(0);
  await expect(ruler.hint).toContainText("the page works normally");
  await ruler.page.locator("#counter").click();
  await expect(ruler.page.locator("#counter")).toHaveText("1");

  for (const name of ["Element", "Box", "Line", "Crosshair", "Magnifier", "Guides", "Outlines"]) {
    await ruler.tool(name).click();
    await isOn(ruler, name, true);
    await ruler.tool(name).click();
    await isOn(ruler, name, false);
  }
  await expect(ruler.host.locator("svg.drawing > *")).toHaveCount(0);
  await expect(ruler.host.getByRole("dialog", { name: "Guides" })).toBeHidden();
});

test("Box and Line are separate tools, and one replaces the other", async ({ ruler }) => {
  await ruler.open();
  await ruler.tool("Box").click();
  await ruler.tool("Line").click();
  await isOn(ruler, "Line", true);
  await isOn(ruler, "Box", false);
  await ruler.press("i");
  await isOn(ruler, "Line", false);
});

test("pointing at a tool explains it, and a click shows the next step", async ({ ruler }) => {
  await ruler.open();
  await ruler.point("#gap-a");
  await expect(ruler.tag).toBeVisible();
  await ruler.tool("Crosshair").hover();
  await expect(ruler.tag).toBeHidden();
  await expect(ruler.about).toContainText("Crosshair Lines across and down the whole window");
  await expect(ruler.about.locator("kbd")).toHaveText("X");
  await ruler.tool("Element").click();
  await expect(ruler.hint).toHaveText("Click an element to see its details.");
  await ruler.point("#gap-a");
  await expect(ruler.about).toBeHidden();
  await ruler.press("Tab");
  await expect(ruler.about).toBeVisible();
});

test("with no tool on, typing in the page stays in the page", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("g");
  await ruler.page.locator("#secret").fill("");
  await ruler.page.locator("#secret").pressSequentially("gexz");
  await expect(ruler.page.locator("#secret")).toHaveValue("gexz");
  await isOn(ruler, "Gap", false);
  await ruler.page.locator("#secret").blur();
  await ruler.press("g");
  await isOn(ruler, "Gap", true);
});

test("F-57 the crosshair follows the pointer in both directions, alone or with a tool", async ({
  ruler,
}) => {
  await ruler.open();
  await ruler.page.evaluate(() => scrollTo(0, 50));
  const line = ruler.host.locator("svg.drawing line.crosshair");
  const position = ruler.host.locator("svg.drawing .coord");
  await ruler.press("x");
  for (const tool of ["Gap", "none"]) {
    if (tool === "none") await ruler.press("g");
    await ruler.page.mouse.move(300, 200);
    await ruler.page.mouse.move(400, 210);
    await expect(line).toHaveCount(2);
    await expect(position).toHaveText(["x 400", "y 260"]);
    expect(await line.first().getAttribute("x2")).toBe("1280");
    expect(await line.last().getAttribute("y2")).toBe("800");
    expect(await line.last().getAttribute("x1")).toBe("400.5");
  }
  await ruler.press("Escape");
  await expect(line).toHaveCount(0);
  await expect(ruler.host).toHaveCount(1);
});

test("F-58 the magnifier enlarges the page under the pointer", async ({ ruler }) => {
  await ruler.page.evaluate(() => {
    const mark = document.createElement("div");
    mark.id = "mark";
    mark.style.cssText =
      "position:absolute;left:600px;top:300px;width:20px;height:20px;background:rgb(255,0,0)";
    document.body.append(mark);
  });
  await ruler.open();
  const lens = ruler.host.locator(".lens");
  /** How many CSS pixels of the lens are red, from its middle to the right. */
  const redWidth = (color = [255, 0, 0]) =>
    lens.locator("canvas").evaluate((element, wanted) => {
      const canvas = element as HTMLCanvasElement;
      const middle = canvas.height / 2;
      const row = canvas.getContext("2d")?.getImageData(0, middle, canvas.width, 1).data ?? [];
      let count = 0;
      for (let i = 0; i < row.length; i += 4) {
        if (wanted.every((value, channel) => Math.abs((row[i + channel] ?? 0) - value) < 40))
          count++;
      }
      return (count * 240) / canvas.width;
    }, color);

  await ruler.press("z");
  await ruler.page.mouse.move(605, 305);
  await ruler.page.mouse.move(610, 310);
  await expect(lens).toBeVisible();
  expect(await lens.boundingBox()).toEqual({ x: 490, y: 190, width: 240, height: 240 });
  expect(await redWidth()).toBeCloseTo(60, -1);

  await ruler.press("+");
  await expect(ruler.host.locator(".zoom output")).toHaveText("4×");
  await expect.poll(() => redWidth()).toBeCloseTo(80, -1);
  await ruler.press("-", "-");
  await expect.poll(() => redWidth()).toBeCloseTo(40, -1);

  // A new picture after the page changes, and after it scrolls.
  await ruler.page.evaluate(() => {
    (document.querySelector("#mark") as HTMLElement).style.background = "rgb(0,0,255)";
  });
  await expect.poll(() => redWidth([0, 0, 255])).toBeCloseTo(40, -1);
  await ruler.page.evaluate(() => scrollTo(0, 100));
  await expect.poll(() => redWidth([0, 0, 255])).toBe(0);
  await ruler.page.mouse.move(610, 210);
  await expect.poll(() => redWidth([0, 0, 255])).toBeCloseTo(40, -1);

  // It works together with measuring.
  await ruler.page.evaluate(() => scrollTo(0, 0));
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.heading).toHaveText("16 px across");
  await expect(lens.locator("svg .distance").first()).toBeAttached();
  await ruler.press("z");
  await expect(lens).toBeHidden();
});

test("F-58 the zoom is remembered", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("z", "+", "+");
  await ruler.page.reload();
  await ruler.open();
  await ruler.tool("Magnifier").click();
  await expect(ruler.host.locator(".zoom output")).toHaveText("6×");
});

test("F-59 the introduction opens beside the ruler until it is turned off", async ({
  ruler,
  context,
}) => {
  const [worker] = context.serviceWorkers();
  await worker?.evaluate(() => chrome.storage.local.clear());
  const popups = () =>
    worker?.evaluate(async () => {
      const found = await chrome.runtime.getContexts({ contextTypes: ["POPUP"] });
      return found.map((item) => item.documentUrl?.split("/").pop());
    });
  await ruler.open();
  await expect.poll(popups).toEqual(["welcome.html"]);

  // A pop-up can't be clicked from a test, so press its buttons on the same page in a tab.
  const page = await context.newPage();
  await page.goto(`${worker?.url().replace("background.js", "")}welcome.html`);
  await expect(page.locator("body")).toContainText("open at the bottom of the page");
  const hide = page.getByRole("checkbox", { name: "Don't show this again" });
  await expect(hide).not.toBeChecked();
  await hide.check();
  await page.reload();
  await expect(hide).toBeChecked();
  await page.screenshot({ path: test.info().outputPath("welcome.png") });
  const closed = page.waitForEvent("close");
  await page.getByRole("button", { name: "Start measuring" }).click();
  await closed;
  await ruler.page.reload();
  await expect.poll(popups).toEqual([]);
  await ruler.open();
  await ruler.press("?");
  await expect(ruler.host.getByRole("dialog", { name: "LayoutGauge help" })).toBeVisible();
  expect(await popups()).toEqual([]);

  await ruler.host.getByRole("button", { name: "Show the introduction" }).click();
  await expect.poll(popups).toEqual(["welcome.html"]);
});
