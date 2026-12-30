import { expect, test } from "./ruler.ts";

test("F-20 to F-22: verdicts, unreadable targets and the last target", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await expect(ruler.verdict).toHaveCount(0);
  await ruler.check("12±1");
  await expect(ruler.verdict).toHaveText("Fail: 4 px too large Measured 16 px, expected 12±1 px");
  await ruler.press("t");
  await ruler.check("abc");
  await expect(ruler.verdict).toHaveText("Use a number such as 16, or 16±1.");

  // Offered, but not applied before Enter.
  await ruler.press("Escape");
  await ruler.pick("#fraction-b");
  await expect(ruler.target).toHaveValue("12±1");
  await expect(ruler.verdict).toHaveCount(0);
  await ruler.press("Enter");
  await expect(ruler.verdict).toContainText("expected 12±1");
});

test("P-1 diagonal elements need a choice of axis", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#diagonal");
  await ruler.check("20");
  await expect(ruler.verdict).toHaveText("Choose which distance to check.");
  await ruler.press("m", "m");
  await expect(ruler.verdict).toHaveText("Pass Measured 20 px, expected 20 px");
});

test("F-23 checks alignment", async ({ ruler }) => {
  await ruler.open();
  await ruler.pick("#gap-a", "#touch-b");
  await ruler.press("a");
  const expected = {
    Left: "Pass Measured 0 px",
    Centre: "Pass Measured 0 px",
    Right: "Pass Measured 0 px",
    Top: "Fail: 40 px too low Measured 40 px",
    Middle: "Fail: 35 px too low Measured 35 px",
    Bottom: "Fail: 30 px too low Measured 30 px",
  };
  await ruler.press("Enter");
  for (const [name, verdict] of Object.entries(expected)) {
    await ruler.card.getByRole("radio", { name }).click();
    await expect(ruler.verdict).toContainText(`${verdict}, expected 0`);
  }
});

test("F-30 and F-31 copy a complete result, without private page content", async ({ ruler }) => {
  await ruler.page.goto(`${ruler.origin}/?token=private-query`);
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.check("12±1");
  await ruler.press("c");
  await expect(ruler.hint).toHaveText("Copied");
  expect(await ruler.readClipboard()).toBe(
    [
      "Spacing check: FAIL",
      "A: div#gap-a (border box)",
      "B: div#gap-b (border box)",
      "Axis: horizontal, right edge of A to left edge of B",
      "Measured: 16 px",
      "Expected: 12 ± 1 px",
      "Difference: +4 px",
      "Viewport: 1280 × 800 CSS px",
    ].join("\n"),
  );
  await ruler.press("Shift+C");
  await expect(ruler.hint).toHaveText("Copied for AI");
  expect(await ruler.readClipboard()).toBe(
    [
      "Spacing check: FAIL",
      'A: [data-testid="gap-a"] (border box)',
      'B: [data-testid="gap-b"] (border box)',
      "Axis: horizontal, right edge of A to left edge of B",
      "Measured: 16 px",
      "Expected: 12 ± 1 px",
      "Difference: +4 px",
      "Viewport: 1280 × 800 CSS px",
      "Fix the gap, then measure it again.",
    ].join("\n"),
  );
});

test("F-32 no copy contains page text, form values or the address", async ({ ruler }) => {
  await ruler.page.goto(`${ruler.origin}/?token=private-query`);
  await ruler.open();
  for (const pair of [
    ["#secret", "#counter"],
    ["#link", "#disabled"],
    ["#fraction-a", "#inner"],
  ]) {
    await ruler.press("n");
    await ruler.pick(...pair);
    for (const key of ["c", "Shift+C"]) {
      await ruler.press(key);
      await expect(ruler.hint).toContainText("Copied");
      const text = await ruler.readClipboard();
      expect(text).toContain("Spacing measurement");
      expect(text).not.toMatch(
        /secret-form-value|price list|Disabled|private-query|127\.0\.0\.1|inner</,
      );
    }
  }
});

test("R16 copies on a page without https", async ({ ruler, context }) => {
  const plain = ruler.origin.replace("127.0.0.1", "staging.test");
  await ruler.page.goto(plain);
  expect(await ruler.page.evaluate(() => isSecureContext)).toBe(false);
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  await ruler.press("c");
  await expect(ruler.hint).toHaveText("Copied");
  const secure = await context.newPage();
  await secure.goto(ruler.origin);
  expect(await secure.evaluate(() => navigator.clipboard.readText())).toContain("Measured: 16 px");
});

test("F-33 shows the text when copying fails", async ({ ruler }) => {
  await ruler.page.goto(ruler.origin.replace("127.0.0.1", "staging.test"));
  await ruler.open();
  await ruler.pick("#gap-a", "#gap-b");
  // Without a recent key press or click, Chrome refuses both ways of copying.
  await ruler.page.evaluate(() => {
    const button = document
      .querySelector("layoutgauge-ruler")
      ?.shadowRoot?.querySelector<HTMLElement>('[data-do="copy"]');
    setTimeout(() => button?.click(), 5500);
  });
  // Don't poll here: every Playwright call counts as a fresh click and would allow copying.
  await new Promise((done) => setTimeout(done, 6200));
  const field = ruler.host.getByRole("textbox", { name: "Text to copy" });
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(/Measured: 16 px/);
  await ruler.press("Escape");
  await expect(field).toBeHidden();
});
