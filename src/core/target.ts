import { LAYOUT_STEP } from "./geometry.ts";

export interface Target {
  expected: number;
  tolerance: number;
}
export interface Verdict {
  pass: boolean;
  /** Measured minus expected. Null when there is nothing to subtract, as with an overlap. */
  difference: number | null;
}
export type ParsedTarget = { ok: true; target: Target } | { ok: false; message: string };

const NUMBER = String.raw`([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))`;
const TARGET = new RegExp(
  String.raw`^${NUMBER}\s*(?:px)?\s*(?:(?:±|\+\s*/?\s*-)\s*${NUMBER}\s*(?:px)?)?$`,
  "i",
);
const toNumber = (text: string) => Number(text.replace(",", "."));

/** Reads `16`, `16±1`, `16+-1`, `16+/-1`, with a decimal point or comma and an optional px. */
export function parseTarget(text: string, allowNegative = false): ParsedTarget {
  const input = text.trim().replaceAll("−", "-");
  if (!input) return { ok: false, message: "Type a target first, such as 16 or 16±1." };
  const match = TARGET.exec(input);
  if (!match?.[1]) return { ok: false, message: "Use a number such as 16, or 16±1." };
  const expected = toNumber(match[1]);
  const tolerance = match[2] ? toNumber(match[2]) : 0;
  if (tolerance < 0) return { ok: false, message: "The tolerance after ± must be 0 or more." };
  if (expected < 0 && !allowNegative) {
    return { ok: false, message: "A distance can't be below 0." };
  }
  return { ok: true, target: { expected, tolerance } };
}

/** Uses full precision. The extra layout step lets a CSS gap of 15.9 px pass 16±0.1. */
export function judge(actual: number, target: Target): Verdict {
  const difference = actual - target.expected;
  return { pass: Math.abs(difference) <= target.tolerance + LAYOUT_STEP, difference };
}

/** At most two decimals. Never "-0". */
export const formatNumber = (value: number) => String(Math.round(value * 100) / 100 || 0);
export const formatPx = (value: number) => `${formatNumber(value)} px`;
export const formatSigned = (value: number) => {
  const text = formatNumber(value);
  return `${Number(text) > 0 ? "+" : ""}${text} px`;
};
export const formatTarget = ({ expected, tolerance }: Target) =>
  tolerance ? `${formatNumber(expected)}±${formatNumber(tolerance)}` : formatNumber(expected);
