import { expect, test } from "./ruler.ts";

for (const order of ["before", "after"]) {
  test(`R10 works over a modal opened ${order} the ruler`, async ({ ruler }) => {
    const showModal = () =>
      ruler.page.evaluate(() =>
        (document.querySelector("#modal") as HTMLDialogElement).showModal(),
      );
    if (order === "before") await showModal();
    await ruler.open();
    if (order === "after") await showModal();
    await expect(ruler.page.locator("#modal > layoutgauge-ruler")).toHaveCount(1);
    await ruler.pick("#modal-a", "#modal-b");
    await expect(ruler.heading).toHaveText("24 px across");

    // Both typing in the field and pressing a button must work.
    await ruler.target.click();
    await ruler.page.keyboard.type("24");
    await ruler.card.getByRole("button", { name: "Check" }).click();
    await expect(ruler.verdict).toHaveText("Pass Measured 24 px, expected 24 px");

    // Esc belongs to the ruler, so the modal stays open.
    await ruler.press("Escape", "Escape");
    await expect(ruler.page.locator("#modal")).toBeVisible();
    await ruler.page.evaluate(() =>
      (document.querySelector("#modal") as HTMLDialogElement).close(),
    );
    await expect(ruler.page.locator("html > layoutgauge-ruler")).toHaveCount(1);
    await expect(ruler.hint).toBeVisible();
  });
}

test("stays above a popover that the page opens later", async ({ ruler }) => {
  await ruler.open();
  await ruler.page.evaluate(() => {
    const popover = document.createElement("div");
    popover.popover = "manual";
    popover.id = "late";
    popover.style.cssText = "inset:0;width:100vw;height:100vh";
    document.body.append(popover);
    popover.showPopover();
  });
  await expect
    .poll(() => ruler.page.evaluate(() => document.elementFromPoint(5, 5)?.localName))
    .toBe("layoutgauge-ruler");
});

test("R11 two taps measure a gap in device mode, and the page does not react", async ({
  ruler,
  context,
}) => {
  const cdp = await context.newCDPSession(ruler.page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    mobile: true,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await ruler.page.reload();
  await ruler.open();
  await ruler.page.evaluate(() => {
    (window as unknown as { seen: string[] }).seen.length = 0;
  });
  const tap = async (x: number, y: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await tap(140, 60);
  await tap(236, 60);
  await expect(ruler.heading).toHaveText("16 px across");
  expect(await ruler.page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(
    [],
  );
});

test("R12 measures inside an open shadow root", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#card button.one", "#card button.two");
  await expect(ruler.heading).toHaveText("24 px across");
  await ruler.press("Shift+C");
  await expect(ruler.hint).toHaveText("Copied for AI");
  expect(await ruler.readClipboard()).toContain("A: #card >>> button:nth-of-type(1) (border box)");
});

test("R13 explains why a frame can't be measured", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#frame");
  await expect(ruler.hint).toContainText("Can't measure here: this is an embedded frame");
  await expect(ruler.host.locator(".badge.a")).toBeHidden();
});

test("R17 leaves the page as it was", async ({ ruler }) => {
  const state = () =>
    ruler.page.evaluate(() => [
      document.documentElement.outerHTML,
      document.adoptedStyleSheets.length,
      document.activeElement?.id,
    ]);
  await ruler.page.locator("#secret").focus();
  const before = await state();
  for (let round = 0; round < 10; round++) {
    await ruler.open();
    await ruler.pick("#gap-a", "#gap-b");
    await ruler.check("16");
    await ruler.press("o", "l");
    await ruler.clickIcon();
    await expect(ruler.host).toHaveCount(0);
  }
  expect(await state()).toEqual(before);
  await ruler.page.locator("#counter").click();
  await expect(ruler.page.locator("#counter")).toHaveText("1");
});

test("the page does not react while measuring", async ({ ruler }) => {
  await ruler.open();
  await ruler.page.evaluate(() => {
    (window as unknown as { seen: string[] }).seen.length = 0;
  });
  await ruler.pick("#link", "#counter");
  await ruler.check("5");
  await ruler.press("Tab", "Tab", "Escape", "Space");
  expect(ruler.page.url()).not.toContain("followed");
  await expect(ruler.page.locator("#counter")).toHaveText("0");
  expect(await ruler.page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(
    [],
  );
});

test("F-53 Esc goes back one step at a time", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.press("Escape");
  await expect(ruler.hint).toContainText("Click the second element");
  await ruler.press("Escape");
  await expect(ruler.hint).toHaveText("Click the first element.");
  await ruler.press("Escape");
  await expect(ruler.host).toHaveCount(0);
});

test("P-5 pause hands the page back", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.press("p");
  await expect(ruler.heading).toHaveText("16 px across");
  await ruler.page.locator("#open-modal").click();
  await expect(ruler.page.locator("#modal")).toBeVisible();
  await ruler.host.getByRole("button", { name: "Continue" }).click();
  await ruler.press("n");
  await ruler.pick("#modal-a", "#modal-b");
  await expect(ruler.heading).toHaveText("24 px across");
});

test("typing p in a page field while paused types a letter", async ({ ruler }) => {
  await ruler.open();
  await ruler.press("p");
  await ruler.page.locator("#secret").fill("");
  await ruler.page.locator("#secret").pressSequentially("pop");
  await expect(ruler.page.locator("#secret")).toHaveValue("pop");
});

test("F-55 explains pages that Chrome blocks", async ({ ruler, context }) => {
  await ruler.page.goto("chrome://version");
  await ruler.clickIcon();
  const [worker] = context.serviceWorkers();
  await expect
    .poll(() =>
      worker?.evaluate(async () => {
        const contexts = await chrome.runtime.getContexts({ contextTypes: ["POPUP"] });
        const [tab] = await chrome.tabs.query({ active: true });
        const badge = await chrome.action.getBadgeText({ tabId: tab?.id ?? 0 });
        return contexts.some((item) => item.documentUrl?.endsWith("blocked.html")) || badge === "!";
      }),
    )
    .toBe(true);
});

test("F-54 every button works with Tab and Enter, and focus stays in the ruler", async ({
  ruler,
}) => {
  await ruler.page.locator("#secret").focus();
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.card).toBeVisible();
  // The first child is the label. A key such as "C" can follow it.
  const focused = () =>
    ruler.page.evaluate(() => {
      const active = document.querySelector("layoutgauge-ruler")?.shadowRoot?.activeElement;
      const label = active?.querySelector(".label") ?? active?.firstChild;
      return label?.textContent ?? active?.localName;
    });
  const seen: (string | null | undefined)[] = [];
  for (let index = 0; index < 24; index++) {
    await ruler.press("Tab");
    seen.push(await focused());
  }
  for (const name of [
    "Change",
    "Check",
    "Copy result",
    "Copy for AI",
    "Alignment",
    "Guides",
    "Pause",
  ]) {
    expect(seen).toContain(name);
  }
  expect(seen).not.toContain(undefined);
  while ((await focused()) !== "Copy result") await ruler.press("Tab");
  await ruler.press("Enter");
  await expect(ruler.hint).toHaveText("Copied");
  await ruler.press("Escape");
  await expect(ruler.page.locator("#secret")).toBeFocused();
});
