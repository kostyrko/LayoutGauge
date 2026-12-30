// The host element, and drawing on top of the page.
import { type Alignment, alignmentPosition, isVertical } from "../core/align.ts";
import {
  type Box,
  between,
  gapLines,
  height,
  insetLines,
  type Line,
  type Point,
  type Relation,
  width,
} from "../core/geometry.ts";
import type { Column } from "../core/guides.ts";
import type { MetricId } from "../core/metrics.ts";
import { formatNumber } from "../core/target.ts";
import type { BoxModel, Sides } from "./box-model.ts";
import { h, s } from "./dom.ts";
import { HOST_TAG, topModal } from "./elements.ts";
import css from "./style.css?inline";

export interface Host {
  element: HTMLElement;
  shadow: ShadowRoot;
  root: HTMLElement;
  shield: HTMLElement;
  svg: SVGElement;
  /** Puts the ruler back above everything. Cheap when nothing changed. */
  keepOnTop(): void;
  /** Something else entered the browser's top layer, so go above it on the next call. */
  restack(): void;
}

/**
 * The ruler is a popover, because only the browser's top layer is above a modal dialog. While a
 * modal is open the browser ignores input outside it, so the host moves inside that modal.
 * See docs/decisions/001-overlay-over-modals.md.
 */
export function createHost(): Host {
  const element = document.createElement(HOST_TAG);
  element.setAttribute("popover", "manual");
  element.lang = "en";
  element.dir = "ltr";
  // Open, so that a click inside can be traced from the window listener.
  const shadow = element.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  shadow.adoptedStyleSheets = [sheet];
  const shield = h("div", { class: "shield" });
  const svg = s("svg", { class: "drawing", "aria-hidden": "true" });
  const root = h("div", { class: "root" }, shield, svg);
  shadow.append(root);
  let covered = false;

  return {
    element,
    shadow,
    root,
    shield,
    svg,
    restack() {
      covered = true;
    },
    keepOnTop() {
      const home = topModal() ?? document.documentElement;
      const moved = element.parentElement !== home;
      const open = !moved && element.matches(":popover-open");
      if (open && !covered) return;
      covered = false;
      const focused = shadow.activeElement;
      if (moved) home.append(element);
      else if (open) element.hidePopover();
      element.showPopover();
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
      const zoom = element.currentCSSZoom;
      if (zoom && zoom !== 1) root.style.zoom = String(1 / zoom);
    },
  };
}

/** Lines through the pointer, with its position on the page at the window's edges. */
export function crosshairDrawing(
  point: Point,
  position: Point,
  viewport: { width: number; height: number },
) {
  // The middle of a pixel, so that the line is one sharp pixel wide.
  const x = Math.floor(point.x) + 0.5;
  const y = Math.floor(point.y) + 0.5;
  const lines: Line[] = [
    { from: { x: 0, y }, to: { x: viewport.width, y } },
    { from: { x, y: 0 }, to: { x, y: viewport.height } },
  ];
  const nearRight = x > viewport.width - 70;
  return [
    ...lines.map((line) => stroke(line, "halo thin")),
    ...lines.map((line) => stroke(line, "crosshair")),
    s(
      "text",
      {
        class: "coord",
        x: at(x + (nearRight ? -6 : 6)),
        y: "14",
        "text-anchor": nearRight ? "end" : "start",
      },
      `x ${formatNumber(position.x)}`,
    ),
    s(
      "text",
      { class: "coord", x: "6", y: at(y < 40 ? y + 16 : y - 6) },
      `y ${formatNumber(position.y)}`,
    ),
  ];
}

const at = (value: number) => String(Math.round(value * 100) / 100);

function rect(box: Box, className: string) {
  return s("rect", {
    x: at(box.left),
    y: at(box.top),
    width: at(Math.max(0, width(box))),
    height: at(Math.max(0, height(box))),
    class: className,
  });
}

export const outlineBox = (box: Box, color: string, thin = false) => [
  rect(box, `halo${thin ? " thin" : ""}`),
  rect(box, `line ${color}${thin ? " thin" : ""}`),
];

const stroke = ({ from, to, helper }: Line, className: string) =>
  s("line", {
    x1: at(from.x),
    y1: at(from.y),
    x2: at(to.x),
    y2: at(to.y),
    class: `${className}${helper ? " helper thin" : ""}`,
  });

export const distanceLine = (line: Line) => [stroke(line, "halo"), stroke(line, "line distance")];

/** In a row that was checked: a mark as well as a colour, so nobody has to tell red from green. */
export type GapState = "" | "off" | "right";
const MARKS: Record<GapState, string> = { "": "", off: "✕ ", right: "✓ " };

function lineLabel({ from, to }: Line, value: number, state: GapState = "") {
  const vertical = Math.abs(to.y - from.y) > Math.abs(to.x - from.x);
  const x = (from.x + to.x) / 2 + (vertical ? 6 : 0);
  const y = (from.y + to.y) / 2 + (vertical ? 4 : -7);
  return s(
    "text",
    { x: at(x), y: at(y), "text-anchor": vertical ? "start" : "middle", class: state },
    MARKS[state] + formatNumber(value),
  );
}

/** Distance lines with their numbers. Empty when the relation has nothing to draw. */
export function distanceDrawing(
  a: Box,
  b: Box,
  relation: Relation,
  state: GapState = "",
): SVGElement[] {
  if (relation.kind === "apart") {
    return (["x", "y"] as const).flatMap((axis) => {
      const value = axis === "x" ? relation.dx : relation.dy;
      if (value <= 0) return [];
      const lines = gapLines(a, b, axis);
      const [main] = lines;
      return [...lines.flatMap(distanceLine), ...(main ? [lineLabel(main, value, state)] : [])];
    });
  }
  if (relation.kind === "nested") {
    const lines = relation.inner === "b" ? insetLines(a, b) : insetLines(b, a);
    return (["left", "top", "right", "bottom"] as const).flatMap((side) => [
      ...distanceLine(lines[side]),
      lineLabel(lines[side], relation.inset[side]),
    ]);
  }
  if (relation.kind === "touching") {
    // Where they meet, so that "touching" can be seen and not only read.
    const { left, top, right, bottom } = between(a, b);
    return distanceLine({ from: { x: left, y: top }, to: { x: right, y: bottom } });
  }
  return [];
}

/** A line along the same edge of both elements. */
export function alignmentDrawing(a: Box, b: Box, id: MetricId | null): SVGElement[] {
  if (!id?.startsWith("align-")) return [];
  const alignment = id.slice("align-".length) as Alignment;
  const left = Math.min(a.left, b.left) - 8;
  const right = Math.max(a.right, b.right) + 8;
  const top = Math.min(a.top, b.top) - 8;
  const bottom = Math.max(a.bottom, b.bottom) + 8;
  return [a, b].flatMap((box, index) => {
    const position = alignmentPosition(box, alignment);
    const line: Line = isVertical(alignment)
      ? { from: { x: left, y: position }, to: { x: right, y: position } }
      : { from: { x: position, y: top }, to: { x: position, y: bottom } };
    return [stroke(line, "halo thin"), stroke(line, `line ${index === 0 ? "a" : "b"}`)];
  });
}

const grow = (box: Box, by: Sides, scale: { x: number; y: number }, sign: 1 | -1): Box => ({
  left: box.left - sign * Math.max(0, by.left) * scale.x,
  top: box.top - sign * Math.max(0, by.top) * scale.y,
  right: box.right + sign * Math.max(0, by.right) * scale.x,
  bottom: box.bottom + sign * Math.max(0, by.bottom) * scale.y,
});

const ring = (outer: Box, inner: Box, className: string) => {
  const path = (box: Box) =>
    `M${at(box.left)} ${at(box.top)}H${at(box.right)}V${at(box.bottom)}H${at(box.left)}Z`;
  return s("path", { d: path(outer) + path(inner), "fill-rule": "evenodd", class: className });
};

export function boxModelDrawing(box: Box, model: BoxModel, scale: { x: number; y: number }) {
  const paddingBox = grow(box, model.border, scale, -1);
  const contentBox = grow(paddingBox, model.padding, scale, -1);
  return [
    ring(grow(box, model.margin, scale, 1), box, "margin"),
    ring(box, paddingBox, "border"),
    ring(paddingBox, contentBox, "padding"),
    rect(contentBox, "content"),
  ];
}

export const columnDrawing = (list: Column[], opacity: number, viewportHeight: number) =>
  list.map(({ left, width: columnWidth }) => {
    const column = rect(
      { left, top: 0, right: left + columnWidth, bottom: viewportHeight },
      "column",
    );
    column.setAttribute("fill-opacity", String(opacity / 100));
    return column;
  });

export function baselineDrawing(
  first: number,
  row: number,
  viewport: { width: number; height: number },
) {
  let path = "";
  for (let y = first; y <= viewport.height; y += row) path += `M0 ${at(y)}H${viewport.width}`;
  return s("path", { d: path, class: "baseline" });
}
