import { describe, expect, it } from "vitest";
import { columns, firstBaseline } from "../../src/core/guides.ts";
import { placeLabel } from "../../src/core/place.ts";

describe("columns", () => {
  // Worked by hand: (width - 2 × margin - gutters) / count.
  it.each([
    [1280, { count: 12, gutter: 24, margin: 40 }, 78, 40, 1162],
    [768, { count: 8, gutter: 16, margin: 24 }, 76, 24, 668],
    [375, { count: 4, gutter: 15, margin: 15 }, 75, 15, 285],
  ])("fits a %d px page", (pageWidth, settings, width, first, last) => {
    const result = columns(pageWidth, { ...settings, opacity: 20 });
    expect(result?.[0]).toEqual({ left: first, width });
    expect(result?.at(-1)).toEqual({ left: last, width });
  });

  it("refuses columns that don't fit", () => {
    expect(columns(100, { count: 12, gutter: 24, margin: 0, opacity: 20 })).toBeNull();
  });
});

describe("firstBaseline", () => {
  it.each([
    [0, 8, 0, 0],
    [3, 8, 0, 5],
    [8, 8, 0, 0],
    [0, 24, 10, 10],
    [20, 24, 10, 14],
  ])("scrolled %d px, row %d, offset %d", (scroll, row, offset, expected) => {
    expect(firstBaseline(scroll, { row, offset })).toBe(expected);
  });
});

describe("placeLabel", () => {
  const viewport = { width: 1000, height: 600 };
  const label = { width: 260, height: 140 };
  const square = (left: number, top: number, size: number) => ({
    left,
    top,
    right: left + size,
    bottom: top + size,
  });

  it.each([
    square(0, 0, 10),
    square(990, 0, 10),
    square(0, 590, 10),
    square(990, 590, 10),
    square(-500, -500, 10),
    square(0, 0, 3000),
  ])("stays inside the viewport", (focus) => {
    const { x, y } = placeLabel(label, focus, [focus], viewport);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x + label.width).toBeLessThanOrEqual(viewport.width);
    expect(y + label.height).toBeLessThanOrEqual(viewport.height);
  });

  it("does not cover the measured elements when there is room", () => {
    const a = { left: 300, top: 200, right: 400, bottom: 240 };
    const b = { left: 416, top: 200, right: 516, bottom: 240 };
    const gap = { left: 400, top: 220, right: 416, bottom: 220 };
    expect(placeLabel(label, gap, [a, b], viewport).y).toBe(252);
  });
});
