import type { Box } from "./geometry.ts";

export const ALIGNMENTS = ["left", "center", "right", "top", "middle", "bottom"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

export const isVertical = (alignment: Alignment) =>
  alignment === "top" || alignment === "middle" || alignment === "bottom";

export const alignmentPosition = (box: Box, alignment: Alignment): number => {
  if (alignment === "center") return (box.left + box.right) / 2;
  if (alignment === "middle") return (box.top + box.bottom) / 2;
  return box[alignment];
};

/** How far B is from A. Positive means B is further right or further down. */
export const alignmentOffset = (a: Box, b: Box, alignment: Alignment) =>
  alignmentPosition(b, alignment) - alignmentPosition(a, alignment);
