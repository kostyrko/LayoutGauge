import { describe, expect, it } from "vitest";
import { type Box, relate } from "../../src/core/geometry.ts";
import {
  alignMetrics,
  check,
  describeAlignment,
  describeRelation,
  distanceHeading,
  distanceMetrics,
  type MetricId,
  verdictText,
} from "../../src/core/metrics.ts";
import { formatNumber, judge, parseTarget } from "../../src/core/target.ts";

const box = (left: number, top: number, width = 80, height = 40): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const target = (expected: number, tolerance = 0) => ({ expected, tolerance });

function run(a: Box, b: Box, chosen: MetricId | null, wanted = target(0)) {
  const relation = relate(a, b);
  const result = check(relation, distanceMetrics(a, b, relation), chosen, wanted);
  return result.state === "done" ? verdictText(result, wanted) : result.state;
}

describe("parseTarget", () => {
  it.each([
    ["16", 16, 0],
    ["16±1", 16, 1],
    [" 16 ± 1 px ", 16, 1],
    ["16px+-1px", 16, 1],
    ["16+/-1", 16, 1],
    ["15,5±0,5", 15.5, 0.5],
    [".5", 0.5, 0],
    ["0", 0, 0],
  ])("reads %s", (text, expected, tolerance) => {
    expect(parseTarget(text)).toEqual({ ok: true, target: { expected, tolerance } });
  });

  it.each(["", "abc", "16±", "16-1", "16 1", "±1", "16±1±1", "1.2.3", "16±-1", "-4"])(
    "explains why %j is refused",
    (text) => {
      expect(parseTarget(text)).toMatchObject({ ok: false, message: expect.any(String) });
    },
  );

  it("allows a negative offset for alignment only", () => {
    expect(parseTarget("-4±1", true)).toEqual({ ok: true, target: target(-4, 1) });
  });
});

describe("judge", () => {
  it("R02 applies the tolerance on both sides", () => {
    expect([15, 17, 17.25, 14.75].map((gap) => judge(gap, target(16, 1)).pass)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("R08 passes a 15.9 px CSS gap that Chromium lays out as 15.890625", () => {
    expect(judge(15.890625, target(16, 0.1)).pass).toBe(true);
  });

  it("never shows a negative zero", () => {
    expect(formatNumber(-0.001)).toBe("0");
  });
});

describe("check", () => {
  it("says how far off a gap is, and in which direction", () => {
    expect(run(box(0, 0), box(99.5, 0), "gap-x", target(16, 1))).toBe(
      "Fail: 3.5 px too large. Measured 19.5 px, expected 16±1 px",
    );
    expect(run(box(0, 0), box(94, 0), "gap-x", target(16, 1))).toBe(
      "Fail: 2 px too small. Measured 14 px, expected 16±1 px",
    );
    expect(run(box(0, 0), box(96, 0), "gap-x", target(16))).toBe(
      "Pass. Measured 16 px, expected 16 px",
    );
  });

  it("R14 fails an overlap even against 0", () => {
    expect(run(box(0, 0), box(76, 0), null)).toBe(
      "Fail: the elements overlap. There is no gap, expected 0 px",
    );
  });

  it("passes touching elements against 0", () => {
    expect(run(box(0, 0), box(80, 0), "gap-x")).toBe("Pass. Measured 0 px, expected 0 px");
  });

  it("P-1 waits for an axis when elements are diagonal", () => {
    expect(run(box(0, 0), box(100, 60), null, target(20))).toBe("choose");
    expect(run(box(0, 0), box(100, 60), "gap-y", target(20))).toBe(
      "Pass. Measured 20 px, expected 20 px",
    );
  });

  it("checks one inner distance", () => {
    expect(run(box(0, 0, 200, 100), box(16, 12), "inset-top", target(12))).toBe(
      "Pass. Measured 12 px, expected 12 px",
    );
  });
});

describe("words", () => {
  it.each([
    [box(96, 0), "16 px across"],
    [box(0, 60), "20 px down"],
    [box(96, 60), "16 px across, 20 px down"],
    [box(80, 0), "Touching, side by side"],
    [box(76, 0), "Overlapping: 4 px across, 40 px down"],
    [box(10, 5, 20, 20), "B is inside A: left 10, top 5, right 50, bottom 15 px"],
  ])("describes the relation", (b, words) => {
    expect(describeRelation(relate(box(0, 0), b))).toBe(words);
  });

  it.each([
    [box(96, 0), "16", "px across", "Right edge of A to left edge of B"],
    [box(96, 60), null, "Diagonal: two distances", "Choose the distance you want to check."],
    [box(10, 5, 20, 20), null, "B is inside A", "Choose the distance you want to check."],
    [
      box(80, 0),
      null,
      "Touching, side by side",
      "There is no gap between A and B. If you expected one, change A or B.",
    ],
  ])("puts the one number that matters first", (b, value, text, caption) => {
    const relation = relate(box(0, 0), b);
    const metrics = distanceMetrics(box(0, 0), b, relation);
    const chosen = metrics.length === 1 ? (metrics[0] ?? null) : null;
    expect(distanceHeading(relation, metrics, chosen)).toEqual({ value, text, caption });
  });

  it("names the measured edges in the right order", () => {
    const path = (a: Box, b: Box) => distanceMetrics(a, b, relate(a, b))[0]?.path;
    expect(path(box(0, 0), box(96, 0))).toBe("horizontal, right edge of A to left edge of B");
    expect(path(box(96, 0), box(0, 0))).toBe("horizontal, left edge of A to right edge of B");
    expect(path(box(0, 0), box(0, 60))).toBe("vertical, bottom edge of A to top edge of B");
  });
});

describe("alignment", () => {
  it("says which way B is off", () => {
    const words = (b: Box, chosen: MetricId) => {
      const metrics = alignMetrics(box(0, 0), b);
      const result = check(relate(box(0, 0), b), metrics, chosen, target(0));
      return result.state === "done" ? verdictText(result, target(0)).split(".")[0] : result.state;
    };
    expect(words(box(100, 4), "align-top")).toBe("Fail: 4 px too low");
    expect(words(box(100, -4), "align-top")).toBe("Fail: 4 px too high");
    expect(words(box(6, 60), "align-left")).toBe("Fail: 6 px too far right");
    expect(words(box(-6, 60), "align-left")).toBe("Fail: 6 px too far left");
  });

  it("measures all six alignments", () => {
    const metrics = alignMetrics(box(0, 0, 100, 40), box(10, 60, 60, 20));
    expect(metrics.map(({ id, value }) => [id, value])).toEqual([
      ["align-left", 10],
      ["align-center", -10],
      ["align-right", -30],
      ["align-top", 60],
      ["align-middle", 50],
      ["align-bottom", 40],
    ]);
    expect(metrics[0] && describeAlignment(metrics[0])).toBe("Left: B is 10 px further right");
    expect(metrics[3] && describeAlignment(metrics[3])).toBe("Top: B is 60 px lower");
  });
});
