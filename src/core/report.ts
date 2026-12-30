// Text for the clipboard. It takes only sizes, selectors and box kinds, so page text,
// form values and addresses cannot reach it.
import type { Relation } from "./geometry.ts";
import { type Check, describeRelation, type Metric } from "./metrics.ts";
import { formatNumber, formatPx, formatSigned, type Target } from "./target.ts";

export interface ElementInfo {
  name: string;
  /** Which box was measured, such as "border box". */
  box: string;
  selector: string;
  /** How many elements the selector finds. */
  matches: number;
}
export interface Viewport {
  width: number;
  height: number;
}
export interface PairReport {
  a: ElementInfo;
  b: ElementInfo;
  relation: Relation;
  metrics: Metric[];
  chosen: Metric | null;
  target: Target | null;
  check: Check;
  viewport: Viewport;
}

const viewportLine = ({ width, height }: Viewport) => `Viewport: ${width} × ${height} CSS px`;
const expectedText = ({ expected, tolerance }: Target) =>
  tolerance ? `${formatNumber(expected)} ± ${formatNumber(tolerance)} px` : formatPx(expected);

const isAlignment = (report: PairReport) =>
  (report.chosen ?? report.metrics[0])?.id.startsWith("align-") ?? false;

function heading(report: PairReport) {
  const subject = isAlignment(report) ? "Alignment" : "Spacing";
  return report.check.state === "done"
    ? `${subject} check: ${report.check.verdict.pass ? "PASS" : "FAIL"}`
    : `${subject} measurement`;
}

function measurementLines(report: PairReport): string[] {
  const { chosen, metrics, relation, check, target } = report;
  const lines: string[] = [];
  if (chosen) {
    lines.push(`Axis: ${chosen.path}`, `Measured: ${formatPx(chosen.value)}`);
    if (relation.kind === "touching") lines.push("Note: the elements touch");
  } else if (metrics.length > 0) {
    lines.push(...metrics.map((metric) => `Measured: ${formatPx(metric.value)} (${metric.path})`));
  } else {
    lines.push(`Measured: no gap. ${describeRelation(relation)}`);
  }
  if (target && check.state === "done") {
    lines.push(`Expected: ${expectedText(target)}`);
    if (check.verdict.difference !== null) {
      lines.push(`Difference: ${formatSigned(check.verdict.difference)}`);
    }
  }
  return lines;
}

export const resultText = (report: PairReport) =>
  [
    heading(report),
    `A: ${report.a.name} (${report.a.box})`,
    `B: ${report.b.name} (${report.b.box})`,
    ...measurementLines(report),
    viewportLine(report.viewport),
  ].join("\n");

function selectorLines(letter: string, { selector, matches, box }: ElementInfo) {
  const lines = [`${letter}: ${selector} (${box})`];
  if (matches !== 1) lines.push(`Note: this selector for ${letter} matches ${matches} elements`);
  return lines;
}

export function aiText(report: PairReport): string {
  const lines = [
    heading(report),
    ...selectorLines("A", report.a),
    ...selectorLines("B", report.b),
    ...measurementLines(report),
    viewportLine(report.viewport),
  ];
  if ([report.a, report.b].some(({ selector }) => selector.includes(" >>> "))) {
    lines.push('Note: " >>> " in a selector steps into an open shadow root');
  }
  if (report.check.state === "done" && !report.check.verdict.pass) {
    const thing = isAlignment(report) ? "alignment" : "gap";
    lines.push(`Fix the ${thing}, then measure it again.`);
  }
  return lines.join("\n");
}

/** Used for one element and for a drawn shape. */
export const sizeText = (title: string, facts: string[], viewport: Viewport) =>
  [title, ...facts, viewportLine(viewport)].join("\n");
