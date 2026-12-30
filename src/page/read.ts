// Reads two boxes for the command. It runs in the page, and uses the extension's own code.
import type { Box } from "../core/geometry.ts";
import { boxKind, boxOf, hasBox } from "./elements.ts";
import { findAll } from "./selector.ts";

export type Found =
  | { state: "found"; box: Box; kind: string }
  | { state: "missing" | "hidden" | "invalid" }
  | { state: "many"; count: number };
export interface Reading {
  a: Found;
  b: Found;
  /** False while web fonts are loading, because they can still move everything. */
  ready: boolean;
}

function find(selector: string): Found {
  let elements: Element[];
  try {
    elements = findAll(selector);
  } catch {
    return { state: "invalid" };
  }
  const [element] = elements;
  if (!element) return { state: "missing" };
  if (elements.length > 1) return { state: "many", count: elements.length };
  if (!hasBox(element)) return { state: "hidden" };
  return { state: "found", box: boxOf(element), kind: boxKind(element).name };
}

export const read = (a: string, b: string): Reading => ({
  a: find(a),
  b: find(b),
  ready: document.fonts.status === "loaded",
});
