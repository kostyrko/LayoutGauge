// All numbers are CSS pixels in one shared coordinate system.
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface Point {
  x: number;
  y: number;
}
export type Axis = "x" | "y";
export type Side = "left" | "top" | "right" | "bottom";

export type Relation =
  | { kind: "apart"; dx: number; dy: number }
  | { kind: "touching"; axis: Axis }
  | { kind: "overlapping"; x: number; y: number }
  | { kind: "nested"; inner: "a" | "b"; inset: Record<Side, number> };

/** Chromium lays out in steps of 1/64 px, so smaller differences are not real. */
export const LAYOUT_STEP = 1 / 64;
const NOISE = LAYOUT_STEP / 2;

export const width = (box: Box) => box.right - box.left;
export const height = (box: Box) => box.bottom - box.top;

const contains = (outer: Box, inner: Box) =>
  inner.left >= outer.left - NOISE &&
  inner.top >= outer.top - NOISE &&
  inner.right <= outer.right + NOISE &&
  inner.bottom <= outer.bottom + NOISE;

const insets = (outer: Box, inner: Box): Record<Side, number> => ({
  left: Math.max(0, inner.left - outer.left),
  top: Math.max(0, inner.top - outer.top),
  right: Math.max(0, outer.right - inner.right),
  bottom: Math.max(0, outer.bottom - inner.bottom),
});

/** Nesting is checked before overlap, so an inner element never reads as "no gap". */
export function relate(a: Box, b: Box): Relation {
  if (contains(a, b)) return { kind: "nested", inner: "b", inset: insets(a, b) };
  if (contains(b, a)) return { kind: "nested", inner: "a", inset: insets(b, a) };

  const dx = Math.max(b.left - a.right, a.left - b.right);
  const dy = Math.max(b.top - a.bottom, a.top - b.bottom);
  if (dx > NOISE || dy > NOISE) {
    return { kind: "apart", dx: dx > NOISE ? dx : 0, dy: dy > NOISE ? dy : 0 };
  }
  if (dx >= -NOISE) return { kind: "touching", axis: "x" };
  if (dy >= -NOISE) return { kind: "touching", axis: "y" };
  return {
    kind: "overlapping",
    x: Math.min(a.right, b.right) - Math.max(a.left, b.left),
    y: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
  };
}

/** The box of a drag, whichever corner it started from. */
export const boxFromPoints = (from: Point, to: Point): Box => ({
  left: Math.min(from.x, to.x),
  top: Math.min(from.y, to.y),
  right: Math.max(from.x, to.x),
  bottom: Math.max(from.y, to.y),
});

/** Keep a line horizontal or vertical, whichever it is closer to. */
export const lockToAxis = (from: Point, to: Point): Point =>
  Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
    ? { x: to.x, y: from.y }
    : { x: from.x, y: to.y };

export interface Line {
  from: Point;
  to: Point;
  /** Dashed helper that carries an edge to where the distance is drawn. */
  helper?: boolean;
}

const middle = (low: number, high: number) => (low + high) / 2;

/** Where two ranges share space, the middle of it. Otherwise null. */
function sharedMiddle(aLow: number, aHigh: number, bLow: number, bHigh: number) {
  const low = Math.max(aLow, bLow);
  const high = Math.min(aHigh, bHigh);
  return high > low ? middle(low, high) : null;
}

/** Lines for the horizontal or vertical gap between two boxes that are apart on that axis. */
export function gapLines(a: Box, b: Box, axis: Axis): Line[] {
  if (axis === "y") {
    const flip = ({ left, top, right, bottom }: Box): Box => ({
      left: top,
      top: left,
      right: bottom,
      bottom: right,
    });
    const swap = ({ x, y }: Point): Point => ({ x: y, y: x });
    return gapLines(flip(a), flip(b), "x").map((line) => ({
      ...line,
      from: swap(line.from),
      to: swap(line.to),
    }));
  }
  const [near, far] = b.left >= a.right ? [a, b] : [b, a];
  const shared = sharedMiddle(a.top, a.bottom, b.top, b.bottom);
  const y = shared ?? middle(near.top, near.bottom);
  const lines: Line[] = [{ from: { x: near.right, y }, to: { x: far.left, y } }];
  if (shared === null) {
    const edge = far.top > y ? far.top : far.bottom;
    lines.push({ from: { x: far.left, y }, to: { x: far.left, y: edge }, helper: true });
  }
  return lines;
}

/** One line from each side of the inner box to the same side of the outer box. */
export function insetLines(outer: Box, inner: Box): Record<Side, Line> {
  const x = middle(inner.left, inner.right);
  const y = middle(inner.top, inner.bottom);
  return {
    left: { from: { x: outer.left, y }, to: { x: inner.left, y } },
    right: { from: { x: inner.right, y }, to: { x: outer.right, y } },
    top: { from: { x, y: outer.top }, to: { x, y: inner.top } },
    bottom: { from: { x, y: inner.bottom }, to: { x, y: outer.bottom } },
  };
}

/** The middle of the space between two boxes, where the eye already is. */
export function between(first: Box, second: Box): Box {
  const x = [first.left, first.right, second.left, second.right].sort((p, q) => p - q);
  const y = [first.top, first.bottom, second.top, second.bottom].sort((p, q) => p - q);
  return { left: x[1] ?? 0, right: x[2] ?? 0, top: y[1] ?? 0, bottom: y[2] ?? 0 };
}
