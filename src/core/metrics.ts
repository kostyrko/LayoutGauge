// A metric is one number that a target can apply to.
import { ALIGNMENTS, type Alignment, alignmentOffset, isVertical } from "./align.ts";
import type { Axis, Box, Relation, Side } from "./geometry.ts";
import {
  formatNumber,
  formatPx,
  formatTarget,
  judge,
  type Target,
  type Verdict,
} from "./target.ts";

export type MetricId = `gap-${Axis}` | `inset-${Side}` | `align-${Alignment}`;
export interface Metric {
  id: MetricId;
  /** Short name for a button. */
  label: string;
  value: number;
  /** Which edges were measured, for reports. */
  path: string;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const axisName = (axis: Axis) => (axis === "x" ? "horizontal" : "vertical");

function gapMetric(a: Box, b: Box, axis: Axis, value: number): Metric {
  const [low, high]: [Side, Side] = axis === "x" ? ["left", "right"] : ["top", "bottom"];
  const forward = b[low] >= a[low];
  return {
    id: `gap-${axis}`,
    label: axis === "x" ? "Across" : "Down",
    value,
    path: `${axisName(axis)}, ${forward ? high : low} edge of A to ${forward ? low : high} edge of B`,
  };
}

/** The distances a person can choose from. Empty when the elements overlap. */
export function distanceMetrics(a: Box, b: Box, relation: Relation): Metric[] {
  switch (relation.kind) {
    case "apart": {
      const metrics: Metric[] = [];
      if (relation.dx > 0) metrics.push(gapMetric(a, b, "x", relation.dx));
      if (relation.dy > 0) metrics.push(gapMetric(a, b, "y", relation.dy));
      return metrics;
    }
    case "touching":
      return [gapMetric(a, b, relation.axis, 0)];
    case "nested":
      return (["left", "top", "right", "bottom"] as const).map((side) => ({
        id: `inset-${side}`,
        label: capital(side),
        value: relation.inset[side],
        path: `${axisName(side === "left" || side === "right" ? "x" : "y")}, ${side} edge of A to ${side} edge of B`,
      }));
    case "overlapping":
      return [];
  }
}

const EDGE_NAMES: Record<Alignment, string> = {
  left: "left edges",
  center: "centres, left to right",
  right: "right edges",
  top: "top edges",
  middle: "middles, top to bottom",
  bottom: "bottom edges",
};
const CHIP_NAMES: Partial<Record<Alignment, string>> = { center: "Centre" };

export const alignMetrics = (a: Box, b: Box): Metric[] =>
  ALIGNMENTS.map((alignment) => ({
    id: `align-${alignment}`,
    label: CHIP_NAMES[alignment] ?? capital(alignment),
    value: alignmentOffset(a, b, alignment),
    path: `${axisName(isVertical(alignment) ? "y" : "x")} offset of B from A, ${EDGE_NAMES[alignment]}`,
  }));

/** The relation in words, so that a bare 0 never has to explain itself. */
export function describeRelation(relation: Relation): string {
  switch (relation.kind) {
    case "apart":
      return [
        relation.dx > 0 && `${formatPx(relation.dx)} across`,
        relation.dy > 0 && `${formatPx(relation.dy)} down`,
      ]
        .filter(Boolean)
        .join(", ");
    case "touching":
      return relation.axis === "x" ? "Touching, side by side" : "Touching, one above the other";
    case "overlapping":
      return `Overlapping: ${formatPx(relation.x)} across, ${formatPx(relation.y)} down`;
    case "nested": {
      const { left, top, right, bottom } = relation.inset;
      const sides = `left ${formatNumber(left)}, top ${formatNumber(top)}, right ${formatNumber(right)}, bottom ${formatNumber(bottom)} px`;
      return `${relation.inner === "b" ? "B is inside A" : "A is inside B"}: ${sides}`;
    }
  }
}

export function describeAlignment(metric: Metric): string {
  if (formatNumber(metric.value) === "0") return `${metric.label}: aligned`;
  const vertical = metric.path.startsWith("vertical");
  const direction = vertical
    ? metric.value > 0
      ? "lower"
      : "higher"
    : metric.value > 0
      ? "further right"
      : "further left";
  return `${metric.label}: B is ${formatPx(Math.abs(metric.value))} ${direction}`;
}

export type Check =
  | { state: "none" }
  | { state: "choose" }
  | { state: "done"; verdict: Verdict; metric: Metric | null };

/**
 * Applies a target. Overlapping elements have no gap, so a distance check always fails.
 * With several distances and none chosen there is no verdict, because a guess could be wrong.
 */
export function check(
  relation: Relation,
  metrics: Metric[],
  chosen: MetricId | null,
  target: Target | null,
): Check {
  if (!target) return { state: "none" };
  if (relation.kind === "overlapping" && metrics.length === 0) {
    return { state: "done", verdict: { pass: false, difference: null }, metric: null };
  }
  const metric = metrics.find((item) => item.id === chosen);
  if (!metric) return { state: "choose" };
  return { state: "done", verdict: judge(metric.value, target), metric };
}

export interface Heading {
  /** The one number that matters, shown large. Null when there are several, or none. */
  value: string | null;
  text: string;
  /** What the numbers mean, or what to do when there is no gap. */
  caption: string;
}

const sentence = ({ path }: Metric) => capital(path.slice(path.indexOf(", ") + 2));

/** What the panel says about the distance between A and B. */
export function distanceHeading(
  relation: Relation,
  metrics: Metric[],
  chosen: Metric | null,
): Heading {
  const caption = chosen ? sentence(chosen) : "Choose the distance you want to check.";
  switch (relation.kind) {
    case "apart":
      if (metrics.length > 1) return { value: null, text: "Diagonal: two distances", caption };
      return {
        value: formatNumber(chosen?.value ?? 0),
        text: `px ${relation.dx > 0 ? "across" : "down"}`,
        caption,
      };
    case "nested":
      return {
        value: null,
        text: relation.inner === "b" ? "B is inside A" : "A is inside B",
        caption,
      };
    default:
      return {
        value: null,
        text: describeRelation(relation),
        caption: "There is no gap between A and B. If you expected one, change A or B.",
      };
  }
}

export interface VerdictWords {
  title: string;
  detail: string;
}

/** Which way a value is wrong, in words that need no plus or minus sign. */
export function wrongWay({ id, path }: Metric, difference: number): string {
  if (!id.startsWith("align-")) return difference > 0 ? "too large" : "too small";
  if (path.startsWith("vertical")) return difference > 0 ? "too low" : "too high";
  return difference > 0 ? "too far right" : "too far left";
}

export function verdictWords(
  { verdict, metric }: Extract<Check, { state: "done" }>,
  target: Target,
): VerdictWords {
  const expected = `expected ${formatTarget(target)} px`;
  if (!metric || verdict.difference === null) {
    return { title: "Fail: the elements overlap", detail: `There is no gap, ${expected}` };
  }
  const { pass, difference } = verdict;
  return {
    title: pass
      ? "Pass"
      : `Fail: ${formatPx(Math.abs(difference))} ${wrongWay(metric, difference)}`,
    detail: `Measured ${formatPx(metric.value)}, ${expected}`,
  };
}

/** The same verdict as one line, for screen readers. */
export function verdictText(done: Extract<Check, { state: "done" }>, target: Target): string {
  const { title, detail } = verdictWords(done, target);
  return `${title}. ${detail}`;
}
