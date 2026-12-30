// Many gaps, one target: the space between neighbours in a row, a list or a grid.
import type { Axis, Box, Relation } from "./geometry.ts";
import { height, LAYOUT_STEP, width } from "./geometry.ts";
import type { VerdictWords } from "./metrics.ts";
import type { ElementInfo, Viewport } from "./report.ts";
import {
  formatNumber,
  formatPx,
  formatSigned,
  formatTarget,
  judge,
  type Target,
} from "./target.ts";

export interface ManyGap {
  /** Position in the whole set, starting at 1. */
  number: number;
  axis: Axis;
  /** Below 0 when the neighbours overlap. */
  value: number;
  /** Positions in the list of boxes. */
  a: number;
  b: number;
  /** Such as "item 3 to item 4". */
  between: string;
}
export type AxisFilter = "all" | Axis;

const NOISE = LAYOUT_STEP / 2;
const shared = (aLow: number, aHigh: number, bLow: number, bHigh: number) =>
  Math.min(aHigh, bHigh) - Math.max(aLow, bLow);
const sharedX = (a: Box, b: Box) => shared(a.left, a.right, b.left, b.right);
const sharedY = (a: Box, b: Box) => shared(a.top, a.bottom, b.top, b.bottom);

/** Side by side: most of their height is shared, and most of their width is not. */
const besides = (a: Box, b: Box) =>
  sharedY(a, b) > Math.min(height(a), height(b)) / 2 &&
  sharedX(a, b) <= Math.min(width(a), width(b)) / 2;

/** Groups boxes into the lines that a reader sees, whatever their order in the page. */
function findLines(boxes: Box[], rightToLeft: boolean): [number, Box][][] {
  const lines: [number, Box][][] = [];
  const sorted = [...boxes.entries()].sort(([, p], [, q]) => p.top - q.top || p.left - q.left);
  for (const item of sorted) {
    const line = lines.at(-1);
    const joins =
      line?.some(([, box]) => besides(box, item[1])) &&
      line.every(([, box]) => sharedX(box, item[1]) <= Math.min(width(box), width(item[1])) / 2);
    if (line && joins) line.push(item);
    else lines.push([item]);
  }
  const sign = rightToLeft ? -1 : 1;
  for (const line of lines) line.sort(([, p], [, q]) => sign * (p.left - q.left));
  return lines;
}

/** Each gap between neighbours, in reading order. Lines have one gap between them. */
export function findGaps(boxes: Box[], rightToLeft = false): ManyGap[] {
  const lines = findLines(boxes, rightToLeft);
  const isList = lines.every((line) => line.length === 1);
  const gaps: ManyGap[] = [];
  const add = (axis: Axis, value: number, a: number, b: number, between: string) =>
    gaps.push({
      ...{ number: gaps.length + 1, axis, a, b, between },
      value: Math.abs(value) <= NOISE ? 0 : value,
    });

  let item = 0;
  for (const [index, line] of lines.entries()) {
    for (const [position, [b, boxB]] of line.entries()) {
      item++;
      const before = line[position - 1];
      if (!before) continue;
      const [a, boxA] = before;
      const value = Math.max(boxB.left - boxA.right, boxA.left - boxB.right);
      add("x", value, a, b, `item ${item - 1} to item ${item}`);
    }
    const next = lines[index + 1];
    if (!next) continue;
    // The closest two that face each other, because items in a line can differ in height.
    const pairs = line.flatMap(([a, boxA]) =>
      next.map(([b, boxB]) => ({
        ...{ a, b, value: boxB.top - boxA.bottom, faces: sharedX(boxA, boxB) > 0 },
      })),
    );
    const facing = pairs.filter(({ faces }) => faces);
    const [closest] = (facing.length ? facing : pairs).sort((p, q) => p.value - q.value);
    if (!closest) continue;
    const names = isList
      ? `item ${item} to item ${item + 1}`
      : `line ${index + 1} to line ${index + 2}`;
    add("y", closest.value, closest.a, closest.b, names);
  }
  return gaps;
}

export const ofAxis = (gaps: ManyGap[], filter: AxisFilter) =>
  filter === "all" ? gaps : gaps.filter(({ axis }) => axis === filter);

/** Overlapping neighbours have no gap, so they never pass. */
const passes = ({ value }: ManyGap, target: Target) => value >= 0 && judge(value, target).pass;
export const offGaps = (gaps: ManyGap[], target: Target | null) =>
  target ? gaps.filter((gap) => !passes(gap, target)) : [];

const direction = (axis: Axis) => (axis === "x" ? "across" : "down");
const size = ({ value }: ManyGap) =>
  value < 0 ? `overlap of ${formatPx(-value)}` : formatPx(value);
const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? "" : "s"}`;

/** Such as "16 px × 3, 20 px". The most common one first, because the others stand out. */
export function tally(gaps: ManyGap[]): string {
  const counts = new Map<string, number>();
  for (const gap of gaps) counts.set(size(gap), (counts.get(size(gap)) ?? 0) + 1);
  const parts = [...counts]
    .sort(([, p], [, q]) => q - p)
    .map(([text, amount]) => (amount > 1 ? `${text} × ${amount}` : text));
  const shown = parts.slice(0, 5).join(", ");
  return parts.length > 5 ? `${shown} and ${parts.length - 5} other sizes` : shown;
}

export function offText(gap: ManyGap, target: Target): string {
  const difference = gap.value - target.expected;
  const wrong =
    gap.value < 0
      ? "no gap"
      : `${formatPx(Math.abs(difference))} ${difference > 0 ? "too large" : "too small"}`;
  return `${size(gap)} ${direction(gap.axis)}, ${wrong}`;
}

export function manyVerdict(gaps: ManyGap[], target: Target): VerdictWords & { pass: boolean } {
  const off = offGaps(gaps, target).length;
  const detail = `Expected ${formatTarget(target)} px`;
  if (!off) {
    const title = gaps.length === 1 ? "Pass: the gap is right" : `Pass: all ${gaps.length} gaps`;
    return { pass: true, title, detail };
  }
  const title = `Fail: ${off} of ${count(gaps.length, "gap")} ${off === 1 ? "is" : "are"} off`;
  return { pass: false, title, detail };
}

export interface ManyReport {
  /** Such as "li.card". */
  itemName: string;
  container: ElementInfo | null;
  /** In the order of the boxes that were measured. */
  selectors: (index: number) => string;
  items: number;
  gaps: ManyGap[];
  filter: AxisFilter;
  target: Target | null;
  viewport: Viewport;
}

/** For the clipboard. Like the other reports, it never holds page text or an address. */
export function manyText(report: ManyReport, forAi: boolean): string {
  const { gaps, target, container, viewport, filter } = report;
  const off = offGaps(gaps, target);
  const verdict = target && manyVerdict(gaps, target);
  const lines = [
    verdict ? `Spacing check: ${verdict.pass ? "PASS" : "FAIL"}` : "Spacing measurement",
    `Items: ${report.items} × ${report.itemName}`,
  ];
  if (container) lines.push(`Inside: ${forAi ? container.selector : container.name}`);
  const which = filter === "all" ? "" : ` ${direction(filter)}`;
  lines.push(`Gaps${which}: ${gaps.length} (${tally(gaps)})`);
  if (target) {
    lines.push(`Expected: ${formatTarget(target).replace("±", " ± ")} px`, `Off: ${off.length}`);
  }
  for (const gap of off) {
    const difference =
      gap.value < 0 ? "" : `, ${formatSigned(gap.value - (target?.expected ?? 0))}`;
    lines.push(
      `- Gap ${gap.number}, ${gap.between}: ${size(gap)} ${direction(gap.axis)}${difference}`,
    );
    if (forAi) {
      lines.push(`  From: ${report.selectors(gap.a)}`, `  To: ${report.selectors(gap.b)}`);
    }
  }
  lines.push(`Viewport: ${formatNumber(viewport.width)} × ${viewport.height} CSS px`);
  if (forAi && off.length) lines.push("Fix these gaps, then measure them again.");
  return lines.join("\n");
}

/** For drawing with the same lines as a single gap. */
export const asRelation = ({ axis, value }: ManyGap): Relation =>
  axis === "x" ? { kind: "apart", dx: value, dy: 0 } : { kind: "apart", dx: 0, dy: value };
