import type { Side } from "../core/geometry.ts";
import { isTilted } from "./elements.ts";

export type Sides = Record<Side, number>;
export interface BoxModel {
  margin: Sides;
  border: Sides;
  padding: Sides;
  content: { width: number; height: number };
  boxSizing: string;
  note: string;
}

const px = (value: string) => Number.parseFloat(value) || 0;

export function readBoxModel(element: Element): BoxModel {
  const style = getComputedStyle(element);
  const sides = (name: (side: Side) => string): Sides => ({
    left: px(style.getPropertyValue(name("left"))),
    top: px(style.getPropertyValue(name("top"))),
    right: px(style.getPropertyValue(name("right"))),
    bottom: px(style.getPropertyValue(name("bottom"))),
  });
  const margin = sides((side) => `margin-${side}`);
  const border = sides((side) => `border-${side}-width`);
  const padding = sides((side) => `padding-${side}`);
  const { width, height } = layoutSize(element);
  const inline = style.display === "inline";
  return {
    margin,
    border,
    padding,
    content: {
      width: Math.max(0, width - border.left - border.right - padding.left - padding.right),
      height: Math.max(0, height - border.top - border.bottom - padding.top - padding.bottom),
    },
    boxSizing: style.boxSizing,
    note:
      inline && (margin.top || margin.bottom)
        ? "Top and bottom margins have no effect on inline elements."
        : "",
  };
}

/** Size before CSS transforms, because margins and padding are given in those units. */
function layoutSize(element: Element) {
  const rect = element.getBoundingClientRect();
  if (!(element instanceof HTMLElement) || !element.offsetWidth) return rect;
  // offsetWidth is rounded. Prefer the exact size unless a transform changed it.
  const same =
    Math.abs(rect.width - element.offsetWidth) < 1 &&
    Math.abs(rect.height - element.offsetHeight) < 1;
  return same ? rect : { width: element.offsetWidth, height: element.offsetHeight };
}

/** On-screen scale of the element, or null when it is tilted and side bands can't be drawn. */
export function overlayScale(element: Element): { x: number; y: number } | null {
  if (isTilted(element)) return null;
  const rect = element.getBoundingClientRect();
  const { width, height } = layoutSize(element);
  return { x: width ? rect.width / width : 1, y: height ? rect.height / height : 1 };
}
