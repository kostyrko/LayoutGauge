import type { Box } from "./geometry.ts";

export interface Size {
  width: number;
  height: number;
}

const SPACE = 12;
const EDGE = 8;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, Math.max(low, high)));

const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/**
 * Puts a label near `focus` and always inside the viewport. It prefers the spot that covers the
 * least of `avoid`, which are the measured elements.
 */
export function placeLabel(label: Size, focus: Box, avoid: Box[], viewport: Size) {
  const centerX = (focus.left + focus.right - label.width) / 2;
  const centerY = (focus.top + focus.bottom - label.height) / 2;
  const around = [focus, ...avoid];
  const spots = around.flatMap((box) => [
    { x: centerX, y: box.bottom + SPACE },
    { x: centerX, y: box.top - SPACE - label.height },
    { x: box.right + SPACE, y: centerY },
    { x: box.left - SPACE - label.width, y: centerY },
  ]);

  let best = { x: EDGE, y: EDGE };
  let bestCost = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    const x = clamp(spot.x, EDGE, viewport.width - EDGE - label.width);
    const y = clamp(spot.y, EDGE, viewport.height - EDGE - label.height);
    const box = { left: x, top: y, right: x + label.width, bottom: y + label.height };
    const covered = avoid.reduce((sum, item) => sum + overlapArea(box, item), 0);
    const distance = Math.hypot(x - centerX, y - centerY);
    // Hiding the measured gap itself is the worst outcome.
    const grown = {
      left: focus.left - 1,
      top: focus.top - 1,
      right: focus.right + 1,
      bottom: focus.bottom + 1,
    };
    const cost = covered + distance * 20 + (overlapArea(box, grown) > 0 ? 1e6 : 0);
    if (cost < bestCost) {
      best = { x, y };
      bestCost = cost;
    }
  }
  return best;
}
