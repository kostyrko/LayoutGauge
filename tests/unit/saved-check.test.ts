import { describe, expect, it } from "vitest";
import type { Box } from "../../src/core/geometry.ts";
import type { MetricId } from "../../src/core/metrics.ts";
import { judgeBoxes, parseChecks, type SavedCheck } from "../../src/core/saved-check.ts";

const entry: SavedCheck = {
  name: "Gap between Back and Next",
  path: "/cart",
  viewport: { width: 1280, height: 800 },
  a: '[data-testid="back"]',
  b: "x-card >>> .next",
  measure: "gap-x",
  expected: 16,
  tolerance: 1,
};
const file = (...checks: unknown[]) => JSON.stringify({ version: 1, checks }, null, 2);
const problems = (text: string) => {
  const result = parseChecks(text);
  return result.ok ? [] : result.problems.map(({ line, message }) => `${line}: ${message}`);
};

describe("parseChecks", () => {
  it("R18 gives back the same elements, axis, target and viewport", () => {
    expect(parseChecks(file(entry))).toEqual({ ok: true, checks: [entry] });
  });

  it("fills in the window size and tolerance", () => {
    const { viewport, tolerance, ...short } = entry;
    expect(parseChecks(file(short))).toEqual({
      ok: true,
      checks: [{ ...entry, viewport, tolerance: 0 }],
    });
  });

  it("names the line of every mistake", () => {
    const text = `{
  "version": 1,
  "checks": [
    { "name": "a \\"quoted\\" {name}", "path": "/", "a": "#a", "b": "#b", "measure": "gap-x", "expected": 1 },
    {
      "name": "Second",
      "path": "/cart?user=1",
      "a": "#a",
      "measure": "gap",
      "expected": "16",
      "tolerence": 1
    }
  ]
}`;
    expect(problems(text)).toEqual([
      expect.stringMatching(/^11: "tolerence" isn't a known field/),
      expect.stringMatching(/^5: "b" must be a CSS selector/),
      expect.stringMatching(/^7: "path" must not have a \? or #/),
      expect.stringMatching(/^9: "measure" must be one of gap-x, gap-y/),
      expect.stringMatching(/^10: "expected" must be a number/),
    ]);
  });

  it.each([
    ["another version", '{\n"version": 2,\n"checks": []}', /^2: "version" must be 1/],
    ["no version", '{ "checks": [] }', /^1: "version" must be 1/],
    ["no checks", '{ "version": 1,\n "checks": [] }', /^2: .*at least one check/],
    ["a list", "[]", /^1: The file must look like/],
    ["an entry that is not an object", '{ "version": 1, "checks": [\n3] }', /^2: Each check/],
    ["a missing comma", '{\n"version": 1\n"checks": [] }', /^3: This isn't valid JSON/],
    ["a file that stops early", '{\n"version": 1,\n', /^2: This isn't valid JSON/],
    ["an empty file", "", /^1: This isn't valid JSON/],
  ])("refuses %s", (_, text, message) => {
    expect(problems(text)).toEqual([expect.stringMatching(message)]);
  });

  it.each([
    { path: "https://example.com/cart" },
    { path: "//example.com" },
    { path: "/\\example.com" },
    { path: "/cart#/pay" },
    { expected: -1 },
    { expected: null },
    { tolerance: -1 },
    { tolerance: null },
    { viewport: { width: 1280 } },
    { viewport: { width: 0, height: 800 } },
    { viewport: { width: 1280, height: 800, scale: 2 } },
    { name: " " },
    { a: "" },
  ])("refuses %j", (change) => {
    expect(problems(file({ ...entry, ...change }))).toHaveLength(1);
  });

  it("allows a negative offset for alignment", () => {
    expect(problems(file({ ...entry, measure: "align-top", expected: -4 }))).toEqual([]);
  });
});

describe("judgeBoxes", () => {
  const box = (left: number, top: number, width = 80, height = 40): Box => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  const a = box(0, 0);
  it.each<[string, Box, MetricId, number, boolean, string]>([
    ["a gap", box(96, 0), "gap-x", 16, true, "gap is 16 px, expected 16±1 px"],
    [
      "R20 a gap that is too small",
      box(92, 0),
      "gap-x",
      16,
      false,
      "gap is 12 px, expected 16±1 px, so it is 4 px too small",
    ],
    [
      "an overlap",
      box(76, 0),
      "gap-x",
      0,
      false,
      "there is no gap across, expected 0±1 px. Found: Overlapping: 4 px across, 40 px down",
    ],
    [
      "an element that moved to the next row",
      box(0, 60),
      "gap-x",
      16,
      false,
      "there is no gap across, expected 16±1 px. Found: 20 px down",
    ],
    [
      "an inner distance",
      box(10, 5, 20, 20),
      "inset-left",
      10,
      true,
      "inner distance, left, is 10 px, expected 10±1 px",
    ],
    [
      "an element that is no longer inside",
      box(96, 0),
      "inset-left",
      10,
      false,
      "neither element is inside the other, expected 10±1 px. Found: 16 px across",
    ],
    [
      "an alignment",
      box(96, 4),
      "align-top",
      0,
      false,
      "offset of B from A, top, is 4 px, expected 0±1 px, so it is 4 px too low",
    ],
  ])("judges %s", (_, b, measure, expected, pass, text) => {
    expect(judgeBoxes(a, b, measure, { expected, tolerance: 1 })).toEqual({ pass, text });
  });
});
