import { expect, it } from "vitest";
import {
  closest,
  describeFinding,
  findOffScale,
  isOnScale,
  parseScale,
  type Reading,
  type Scale,
} from "../../src/core/scale.ts";

const scale = (text: string): Scale => {
  const parsed = parseScale(text);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed.scale;
};

it("reads one step or a list of sizes", () => {
  expect(scale("4")).toEqual({ step: 4 });
  expect(scale(" 4 px ")).toEqual({ step: 4 });
  expect(scale("16, 4,8px")).toEqual({ sizes: [4, 8, 16] });
  for (const wrong of ["", "0", "-4", "four", "4, x"]) expect(parseScale(wrong).ok).toBe(false);
});

it("accepts zero, multiples and rounding by the browser, and counts negative margins by size", () => {
  const four = scale("4");
  for (const value of [0, 1, -1, 4, 16, 400, -8, 15.99, 16.01])
    expect(isOnScale(value, four)).toBe(true);
  for (const value of [2, 13, -13, 15.9]) expect(isOnScale(value, four)).toBe(false);
  const list = scale("4, 8, 16");
  expect(isOnScale(12, list)).toBe(false);
  expect(isOnScale(32, list)).toBe(false);
});

it("says which sizes on the scale are nearest", () => {
  expect(closest(13, scale("4"))).toBe("12 or 16");
  expect(closest(-13, scale("4"))).toBe("-12 or -16");
  expect(closest(40, scale("4, 8, 16"))).toBe("16");
});

it("R26 lists only the 13 px spacing, once for elements with the same name", () => {
  const read = (element: string, value: number, side: "left" | "right"): Reading<string> => ({
    ...{ element, name: "li.card", kind: "padding", side, value },
  });
  const findings = findOffScale(
    ["one", "two"].flatMap((name) => [
      { ...read(name, 8, "left"), kind: "margin" as const },
      { ...read(name, 16, "right"), kind: "margin" as const },
      read(name, 13, "left"),
      read(name, 13, "right"),
    ]),
    scale("4"),
  );
  expect(findings).toHaveLength(1);
  expect(findings[0]?.elements).toEqual(["one", "two"]);
  expect(findings.map(describeFinding)).toEqual(["13 px padding, left and right"]);
});
