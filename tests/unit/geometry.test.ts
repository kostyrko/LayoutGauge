import { describe, expect, it } from "vitest";
import { type Box, boxFromPoints, gapLines, lockToAxis, relate } from "../../src/core/geometry.ts";

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("relate", () => {
  const a = box(100, 60, 80, 40);

  it("R01 measures a gap the same way in both directions", () => {
    const b = box(196, 60, 80, 40);
    expect(relate(a, b)).toEqual({ kind: "apart", dx: 16, dy: 0 });
    expect(relate(b, a)).toEqual({ kind: "apart", dx: 16, dy: 0 });
  });

  it("reports both gaps of diagonal elements", () => {
    expect(relate(a, box(200, 130, 10, 10))).toEqual({ kind: "apart", dx: 20, dy: 30 });
  });

  it("R03 tells touching from overlapping", () => {
    expect(relate(a, box(180, 60, 80, 40))).toEqual({ kind: "touching", axis: "x" });
    expect(relate(a, box(100, 100, 80, 40))).toEqual({ kind: "touching", axis: "y" });
    expect(relate(a, box(176, 60, 80, 40))).toEqual({ kind: "overlapping", x: 4, y: 40 });
  });

  it("R07 gives four inner distances for nested elements", () => {
    const inner = box(116, 72, 20, 10);
    const inset = { left: 16, top: 12, right: 44, bottom: 18 };
    expect(relate(a, inner)).toEqual({ kind: "nested", inner: "b", inset });
    expect(relate(inner, a)).toEqual({ kind: "nested", inner: "a", inset });
  });

  it("treats a zero-size and an identical box as nested", () => {
    expect(relate(a, a).kind).toBe("nested");
    expect(relate(a, box(110, 70, 0, 0)).kind).toBe("nested");
  });

  it("ignores differences smaller than a layout step", () => {
    expect(relate(a, box(180.004, 60, 80, 40)).kind).toBe("touching");
    expect(relate(a, box(180 + 1 / 64, 60, 80, 40)).kind).toBe("apart");
  });
});

describe("drawing", () => {
  it("R05 accepts a drag in any direction", () => {
    const expected = box(100, 60, 150, 80);
    expect(boxFromPoints({ x: 250, y: 140 }, { x: 100, y: 60 })).toEqual(expected);
    expect(boxFromPoints({ x: 100, y: 140 }, { x: 250, y: 60 })).toEqual(expected);
  });

  it("locks to the longer axis", () => {
    expect(lockToAxis({ x: 0, y: 0 }, { x: 10, y: 4 })).toEqual({ x: 10, y: 0 });
    expect(lockToAxis({ x: 0, y: 0 }, { x: 3, y: -8 })).toEqual({ x: 0, y: -8 });
  });
});

describe("gapLines", () => {
  it("draws through the shared space", () => {
    expect(gapLines(box(0, 0, 10, 10), box(20, 4, 10, 10), "x")).toEqual([
      { from: { x: 10, y: 7 }, to: { x: 20, y: 7 } },
    ]);
  });

  it("adds a helper line when nothing is shared", () => {
    const [down, helper] = gapLines(box(0, 0, 10, 10), box(20, 30, 10, 10), "y");
    expect(down).toEqual({ from: { x: 5, y: 10 }, to: { x: 5, y: 30 } });
    expect(helper).toEqual({ from: { x: 5, y: 30 }, to: { x: 20, y: 30 }, helper: true });
  });
});
