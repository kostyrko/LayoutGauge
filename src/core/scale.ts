// A spacing scale, and the margins, padding and gaps that are not on it.
import { LAYOUT_STEP } from "./geometry.ts";
import { formatNumber, formatPx } from "./target.ts";

/** One number means every multiple of it. Several numbers mean only those. */
export type Scale = { step: number } | { sizes: number[] };
export type ParsedScale = { ok: true; scale: Scale } | { ok: false; message: string };

export const DEFAULT_SCALE = "4";

export function parseScale(text: string): ParsedScale {
  const parts = text
    .trim()
    .split(/[\s,;]+/)
    .filter((part) => part && part.toLowerCase() !== "px");
  const sizes = parts.map((part) => Number(part.replace(/px$/i, "")));
  if (!sizes.length || sizes.some((size) => !Number.isFinite(size) || size <= 0)) {
    return { ok: false, message: "Use one number such as 4, or a list such as 4, 8, 16." };
  }
  const [step = 0] = sizes;
  if (sizes.length > 1) {
    return { ok: true, scale: { sizes: [...new Set(sizes)].sort((p, q) => p - q) } };
  }
  return { ok: true, scale: { step } };
}

/** The scale's sizes just below and above a value. */
function around(value: number, scale: Scale): number[] {
  if ("step" in scale) {
    const below = Math.floor(value / scale.step) * scale.step;
    return [below, below + scale.step];
  }
  const below = scale.sizes.filter((size) => size <= value).at(-1) ?? 0;
  const higher = scale.sizes.find((size) => size > value);
  return higher === undefined ? [below] : [below, higher];
}

/** One pixel usually makes room for a border. It is not spacing that anyone chose. */
const NUDGE = 1;

/** Zero is always fine. A negative margin counts by its size. */
export function isOnScale(value: number, scale: Scale): boolean {
  const size = Math.abs(value);
  return (
    size <= NUDGE + LAYOUT_STEP ||
    around(size, scale).some((item) => Math.abs(item - size) <= LAYOUT_STEP)
  );
}

export const describeScale = (scale: Scale) =>
  "step" in scale
    ? `multiples of ${formatPx(scale.step)}`
    : `${scale.sizes.map(formatNumber).join(", ")} px`;

export const closest = (value: number, scale: Scale) =>
  around(Math.abs(value), scale)
    .map((size) => formatNumber(value < 0 ? -size : size))
    .join(" or ");

export type SpacingKind = "margin" | "padding" | "gap";
export type SpacingSide = "top" | "right" | "bottom" | "left" | "row" | "column";
export interface Reading<T> {
  element: T;
  /** Elements with the same name are listed together. */
  name: string;
  kind: SpacingKind;
  side: SpacingSide;
  value: number;
}
export interface Finding<T> {
  key: string;
  name: string;
  kind: SpacingKind;
  sides: SpacingSide[];
  value: number;
  elements: T[];
}

/** One finding for each spacing that repeats on elements with the same name. */
export function findOffScale<T>(readings: Iterable<Reading<T>>, scale: Scale): Finding<T>[] {
  const single = new Map<T, Map<string, Finding<T>>>();
  for (const { element, name, kind, side, value } of readings) {
    if (isOnScale(value, scale)) continue;
    const own = single.get(element) ?? new Map<string, Finding<T>>();
    single.set(element, own);
    const id = `${kind} ${formatNumber(value)}`;
    const found = own.get(id);
    if (found) found.sides.push(side);
    else own.set(id, { key: "", name, kind, sides: [side], value, elements: [element] });
  }
  const groups = new Map<string, Finding<T>>();
  for (const own of single.values()) {
    for (const [id, finding] of own) {
      const key = `${id} ${finding.sides.join(" ")} ${finding.name}`;
      const group = groups.get(key);
      if (group) group.elements.push(...finding.elements);
      else groups.set(key, { ...finding, key });
    }
  }
  // The sort keeps the page's order for findings that repeat equally often.
  return [...groups.values()].sort((p, q) => q.elements.length - p.elements.length);
}

function sidesText(kind: SpacingKind, sides: SpacingSide[]) {
  if (kind === "gap") {
    return sides.length === 2 ? "" : sides[0] === "row" ? "between rows" : "between columns";
  }
  if (sides.length === 4) return "on all sides";
  const ordered = (["top", "bottom", "left", "right"] as const).filter((side) =>
    sides.includes(side),
  );
  return ordered.join(ordered.length === 2 ? " and " : ", ");
}

/** Such as "13 px padding, left and right". */
export function describeFinding<T>({ kind, sides, value }: Finding<T>): string {
  const where = sidesText(kind, sides);
  const joint = kind === "gap" || sides.length === 4 ? " " : ", ";
  return `${formatPx(value)} ${kind}${where && joint}${where}`;
}

export interface ScanReport {
  scale: Scale;
  checked: number;
  findings: { text: string; name: string; count: number; closest: string; selector: string }[];
  viewport: { width: number; height: number };
}

/** A list of things to look at. It never says that a page passes or fails. */
export function scanText({ scale, checked, findings, viewport }: ScanReport): string {
  return [
    `Spacing off the scale: ${findings.length}`,
    `Scale: ${describeScale(scale)}`,
    `Elements read: ${checked}`,
    ...findings.map(
      ({ text, name, count, closest: near, selector }) =>
        `- ${text}: ${name}${count > 1 ? ` × ${count}` : ""}. On the scale: ${near} px. ${count > 1 ? "First one" : "Element"}: ${selector}`,
    ),
    `Viewport: ${viewport.width} × ${viewport.height} CSS px`,
  ].join("\n");
}
