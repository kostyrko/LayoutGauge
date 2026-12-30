// Reading elements: which one is under the pointer, how to walk the tree, and its box.
import type { Box, Point } from "../core/geometry.ts";

export const HOST_TAG = "layoutgauge-ruler";

const isHost = (element: Element) => element.localName === HOST_TAG;

const within = (box: Box, { x, y }: Point) =>
  x >= box.left && x < box.right && y >= box.top && y < box.bottom;

/** Boxes with `pointer-events: none`, such as many disabled buttons, are skipped by the browser. */
function clickThroughChild(element: Element, point: Point): Element | null {
  for (const child of [...children(element)].reverse()) {
    if (!within(child.getBoundingClientRect(), point)) continue;
    const { pointerEvents, visibility } = getComputedStyle(child);
    if (pointerEvents === "none" && visibility === "visible") return child;
  }
  return null;
}

/** The innermost element at a point, looking inside open shadow roots. */
export function elementAt(point: Point): Element | null {
  let root: Document | ShadowRoot = document;
  let found: Element | null = null;
  for (;;) {
    const scope: Document | ShadowRoot = root;
    const next: Element | undefined = scope
      .elementsFromPoint(point.x, point.y)
      .find((element) => !isHost(element) && element.getRootNode() === scope);
    if (!next) break;
    found = next;
    if (!next.shadowRoot) break;
    root = next.shadowRoot;
  }
  while (found) {
    const child = clickThroughChild(found, point);
    if (!child) break;
    found = child;
  }
  return found;
}

/** The open modal dialog that the browser currently limits input to. */
export function topModal(): Element | null {
  const open = document.querySelectorAll("dialog:modal");
  let element = document.elementsFromPoint(1, 1).find((item) => !isHost(item));
  while (element?.shadowRoot) {
    const root: ShadowRoot = element.shadowRoot;
    const inner = root
      .elementsFromPoint(1, 1)
      .find((item) => !isHost(item) && item.getRootNode() === root);
    if (!inner) break;
    element = inner;
  }
  for (let current: Element | null | undefined = element; current; current = above(current)) {
    if (current.matches("dialog:modal")) return current;
  }
  return open[open.length - 1] ?? null;
}

export const above = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

export const hasBox = (element: Element) => element.getClientRects().length > 0;

/** Children that take up space. A wrapper with `display: contents` is replaced by its children. */
export function children(element: Element): Element[] {
  const list = element.shadowRoot?.children.length
    ? element.shadowRoot.children
    : element.localName === "slot" && (element as HTMLSlotElement).assignedElements().length
      ? (element as HTMLSlotElement).assignedElements()
      : element.children;
  return [...list].flatMap((child) => {
    if (isHost(child)) return [];
    if (hasBox(child)) return [child];
    return getComputedStyle(child).display === "contents" ? children(child) : [];
  });
}

/** The nearest ancestor that takes up space. */
export function parent(element: Element): Element | null {
  let current = element.assignedSlot ?? above(element);
  while (current && !hasBox(current)) current = current.assignedSlot ?? above(current);
  return current;
}

export type Direction = "parent" | "child" | "previous" | "next";
const lastChild = new WeakMap<Element, Element>();

export function neighbour(element: Element, direction: Direction): Element | null {
  if (direction === "parent") {
    const target = parent(element);
    if (target) lastChild.set(target, element);
    return target;
  }
  if (direction === "child") {
    const list = children(element);
    const last = lastChild.get(element);
    return last && list.includes(last) ? last : (list[0] ?? null);
  }
  const container = parent(element);
  if (!container) return null;
  const list = children(container);
  return list[list.indexOf(element) + (direction === "next" ? 1 : -1)] ?? null;
}

export function boxOf(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

/** True when the element or an ancestor is rotated or skewed. */
export function isTilted(element: Element): boolean {
  for (let current: Element | null = element; current; current = above(current)) {
    const { transform, rotate } = getComputedStyle(current);
    if (rotate !== "none") return true;
    if (transform !== "none") {
      const matrix = new DOMMatrix(transform);
      if (Math.abs(matrix.b) > 1e-6 || Math.abs(matrix.c) > 1e-6 || !matrix.is2D) return true;
    }
  }
  return false;
}

export interface BoxKind {
  name: string;
  /** Why the number may look different from what the eye expects. */
  note: string;
}

export function boxKind(element: Element): BoxKind {
  if (isTilted(element)) {
    return {
      name: "bounding box",
      note: "It is rotated, so the straight box around it was measured.",
    };
  }
  const { display } = getComputedStyle(element);
  if (display === "inline" && !isReplaced(element) && element instanceof HTMLElement) {
    const lines = element.getClientRects().length;
    const thing = element.localName === "a" ? "link" : "text";
    return lines > 1
      ? {
          name: "bounding box",
          note: `The ${thing} wraps, so one box around all its lines was measured.`,
        }
      : {
          name: "inline box",
          note: `The ${thing}'s own box was measured. It can be smaller than the line it sits in.`,
        };
  }
  return { name: "border box", note: "" };
}

const isReplaced = (element: Element) =>
  /^(img|video|canvas|iframe|input|textarea|select|button|embed|object|audio)$/.test(
    element.localName,
  );

export const isFrame = (element: Element) =>
  /^(iframe|frame|embed|object|fencedframe)$/.test(element.localName);

const TEST_ATTRIBUTES = ["data-testid", "data-test-id", "data-test", "data-cy", "data-qa"];

export function testIdOf(element: Element) {
  for (const attribute of TEST_ATTRIBUTES) {
    const value = element.getAttribute(attribute);
    if (value) return { attribute, value };
  }
  return null;
}

/** A short developer name. It never uses text, labels or values from the page. */
export function nameOf(element: Element): string {
  const tag = element.localName;
  if (element.id) return `${tag}#${shorten(element.id)}`;
  const testId = testIdOf(element);
  if (testId) return `${tag}[${shorten(testId.value)}]`;
  const [first] = element.classList;
  return first ? `${tag}.${shorten(first)}` : tag;
}

const shorten = (text: string) => (text.length > 28 ? `${text.slice(0, 27)}…` : text);
