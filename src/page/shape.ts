// Boxes and lines drawn by hand.
import { type Box, boxFromPoints, lockToAxis, type Point } from "../core/geometry.ts";
import { formatNumber, formatPx } from "../core/target.ts";
import type { Direction } from "./elements.ts";

/** Drawn shapes use page coordinates, so they stay in place while the page scrolls. */
export interface Shape {
  tool: "box" | "line";
  from: Point;
  to: Point;
}
export const toPage = ({ x, y }: Point): Point => ({ x: x + scrollX, y: y + scrollY });
export const drawTo = (current: Shape, point: Point, locked: boolean) => {
  const end = toPage(point);
  return locked && current.tool === "line" ? lockToAxis(current.from, end) : end;
};

export const shapeTitle = ({ tool: kind }: Shape) => (kind === "box" ? "Drawn box" : "Drawn line");
export function shapeFacts({ tool: kind, from, to }: Shape): string[] {
  const x = to.x - from.x;
  const y = to.y - from.y;
  return kind === "box"
    ? [`Size: ${formatNumber(Math.abs(x))} × ${formatPx(Math.abs(y))}`]
    : [
        `Length: ${formatPx(Math.hypot(x, y))}`,
        `X change: ${formatPx(x)}`,
        `Y change: ${formatPx(y)}`,
      ];
}

export function shapeBox({ from, to }: Shape): Box {
  const box = boxFromPoints(from, to);
  return {
    left: box.left - scrollX,
    top: box.top - scrollY,
    right: box.right - scrollX,
    bottom: box.bottom - scrollY,
  };
}

const STEPS: Record<Direction, Point> = {
  parent: { x: 0, y: -1 },
  child: { x: 0, y: 1 },
  previous: { x: -1, y: 0 },
  next: { x: 1, y: 0 },
};

/** Moves the end of a shape. Without one, it starts in the middle of the window. */
export function nudge(shape: Shape | null, tool: Shape["tool"], direction: Direction, by: number) {
  const start = toPage({ x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) });
  const current = shape ?? { tool, from: start, to: start };
  const { x, y } = STEPS[direction];
  return { ...current, to: { x: current.to.x + x * by, y: current.to.y + y * by } };
}
