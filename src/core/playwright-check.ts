// A saved check as a Playwright test that needs nothing from LayoutGauge.
import { LAYOUT_STEP } from "./geometry.ts";
import type { MetricId } from "./metrics.ts";
import type { SavedCheck } from "./saved-check.ts";
import { formatTarget } from "./target.ts";

const text = (value: string) => JSON.stringify(value);

/** Lines that work out `distance` from the boxes `a` and `b`. */
function distanceLines(measure: MetricId): string[] {
  switch (measure) {
    case "gap-x":
      return ["const distance = Math.max(b.left - a.right, a.left - b.right);"];
    case "gap-y":
      return ["const distance = Math.max(b.top - a.bottom, a.top - b.bottom);"];
    case "align-center":
      return ["const distance = (b.left + b.right) / 2 - (a.left + a.right) / 2;"];
    case "align-middle":
      return ["const distance = (b.top + b.bottom) / 2 - (a.top + a.bottom) / 2;"];
  }
  const [kind, side] = measure.split("-");
  if (kind === "align") return [`const distance = b.${side} - a.${side};`];
  return [
    "const [outer, inner] = a.width * a.height > b.width * b.height ? [a, b] : [b, a];",
    "const inset = {",
    "  left: inner.left - outer.left,",
    "  top: inner.top - outer.top,",
    "  right: outer.right - inner.right,",
    "  bottom: outer.bottom - inner.bottom,",
    "};",
    'expect(Math.min(...Object.values(inset)), "One element must be inside the other")',
    `  .toBeGreaterThanOrEqual(-${LAYOUT_STEP});`,
    `const distance = inset.${side};`,
  ];
}

/** Playwright looks inside open shadow roots, so each step becomes a chained locator. */
const locator = (selector: string) =>
  `page${selector
    .split(" >>> ")
    .map((part) => `.locator(${text(part)})`)
    .join("")}`;

export function playwrightText(check: SavedCheck): string {
  const { name, path, viewport, a, b, measure, expected, tolerance } = check;
  // A negative gap is an overlap, which must fail even when the tolerance reaches below 0.
  const lowest = measure.startsWith("align-")
    ? expected - tolerance
    : Math.max(0, expected - tolerance);
  const message = text(`${measure} should be ${formatTarget(check)} px`);
  return `import { expect, type Locator, test } from "@playwright/test";

// Set "baseURL" in playwright.config.ts to your site's address.
test(${text(name)}, async ({ page }) => {
  await page.setViewportSize({ width: ${viewport.width}, height: ${viewport.height} });
  await page.goto(${text(path)});

  const boxOf = async (element: Locator) => {
    await expect(element).toBeVisible();
    return element.evaluate((node) => node.getBoundingClientRect().toJSON());
  };
  // Tries again for a moment, because a page can still move after it has loaded.
  await expect(async () => {
    const a = await boxOf(${locator(a)});
    const b = await boxOf(${locator(b)});
${distanceLines(measure)
  .map((line) => `    ${line}`)
  .join("\n")}
    // ${LAYOUT_STEP} px is the size of the steps in which Chrome places elements.
    expect(distance, ${message}).toBeGreaterThanOrEqual(${lowest} - ${LAYOUT_STEP});
    expect(distance, ${message}).toBeLessThanOrEqual(${expected + tolerance} + ${LAYOUT_STEP});
  }).toPass({ timeout: 5000 });
});
`;
}
