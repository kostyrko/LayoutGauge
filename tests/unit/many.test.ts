import { describe, expect, it } from "vitest";
import type { Box } from "../../src/core/geometry.ts";
import {
  findGaps,
  type ManyReport,
  manyText,
  manyVerdict,
  offGaps,
  tally,
} from "../../src/core/many.ts";

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const values = (boxes: Box[], rightToLeft = false) =>
  findGaps(boxes, rightToLeft).map(({ axis, value, between }) => [axis, value, between]);

describe("findGaps", () => {
  // Five cards of 100 px. The gaps are 16, 16, 20 and 16 px.
  const cards = [0, 116, 232, 352, 468].map((left) => box(left, 0, 100, 50));

  it("R22 lists only the third gap, at +4 px", () => {
    const gaps = findGaps(cards);
    expect(gaps.map(({ value }) => value)).toEqual([16, 16, 20, 16]);
    const target = { expected: 16, tolerance: 0 };
    expect(offGaps(gaps, target)).toMatchObject([
      { number: 3, value: 20, between: "item 3 to item 4" },
    ]);
    expect(manyVerdict(gaps, target).title).toBe("Fail: 1 of 4 gaps is off");
    expect(manyVerdict(gaps, { expected: 18, tolerance: 2 }).title).toBe("Pass: all 4 gaps");
    expect(tally(gaps)).toBe("16 px × 3, 20 px");
  });

  it("reads lines from left to right, or from right to left, whatever the page's order", () => {
    expect(values([...cards].reverse())).toEqual(values(cards));
    expect(values(cards, true).map(([, value]) => value)).toEqual([16, 20, 16, 16]);
  });

  it("measures a wrapped row in both directions", () => {
    const wrapped = [box(0, 0, 100, 50), box(116, 0, 100, 80), box(0, 104, 100, 50)];
    // The first and third face each other: 104 - 50.
    expect(values(wrapped)).toEqual([
      ["x", 16, "item 1 to item 2"],
      ["y", 54, "line 1 to line 2"],
    ]);
  });

  it("measures a list from top to bottom", () => {
    expect(values([box(0, 0, 90, 20), box(0, 28, 50, 20), box(0, 60, 90, 20)])).toEqual([
      ["y", 8, "item 1 to item 2"],
      ["y", 12, "item 2 to item 3"],
    ]);
  });

  it("copes with a tall item beside two short ones", () => {
    expect(values([box(0, 0, 100, 110), box(116, 0, 100, 50), box(116, 60, 100, 50)])).toEqual([
      ["x", 16, "item 1 to item 2"],
      ["y", 10, "line 1 to line 2"],
    ]);
  });

  it("never passes neighbours that overlap, and accepts touching ones for 0", () => {
    const zero = { expected: 0, tolerance: 10 };
    const overlapping = findGaps([box(0, 0, 40, 40), box(32, 0, 40, 40)]);
    expect(overlapping).toMatchObject([{ axis: "x", value: -8 }]);
    expect(offGaps(overlapping, zero)).toHaveLength(1);
    expect(offGaps(findGaps([box(0, 0, 40, 40), box(40, 0, 40, 40)]), zero)).toHaveLength(0);
  });

  it("writes a report without anything from the page's text", () => {
    const report: ManyReport = {
      itemName: "li.card",
      container: { name: "ul.cards", box: "border box", selector: "#cards", matches: 1 },
      selectors: (index) => `li:nth-of-type(${index + 1})`,
      ...{ items: 5, gaps: findGaps(cards), filter: "all" },
      target: { expected: 16, tolerance: 1 },
      viewport: { width: 1280, height: 800 },
    };
    expect(manyText(report, true)).toBe(
      [
        "Spacing check: FAIL",
        "Items: 5 × li.card",
        "Inside: #cards",
        "Gaps: 4 (16 px × 3, 20 px)",
        "Expected: 16 ± 1 px",
        "Off: 1",
        "- Gap 3, item 3 to item 4: 20 px across, +4 px",
        "  From: li:nth-of-type(3)",
        "  To: li:nth-of-type(4)",
        "Viewport: 1280 × 800 CSS px",
        "Fix these gaps, then measure them again.",
      ].join("\n"),
    );
    expect(manyText({ ...report, target: null }, false)).toContain("Spacing measurement");
  });
});
