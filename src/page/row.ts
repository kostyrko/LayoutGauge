// Finds the row, list or grid that an element belongs to.
import { boxOf, children, parent } from "./elements.ts";

export interface Row {
  container: Element;
  items: Element[];
}

const outOfFlow = (element: Element) =>
  /^(absolute|fixed)$/.test(getComputedStyle(element).position);

function similar(a: Element, b: Element) {
  if (a.localName !== b.localName) return false;
  if (!a.classList.length || !b.classList.length) return true;
  return [...a.classList].some((name) => b.classList.contains(name));
}

function siblings(element: Element) {
  const container = parent(element);
  if (!container || element === document.body) return null;
  const floats = outOfFlow(element);
  const items = children(container).filter((item) => {
    const { left, right, top, bottom } = boxOf(item);
    return right > left && bottom > top && outOfFlow(item) === floats;
  });
  return items.includes(element) ? { container, items } : null;
}

/** Neighbours that look like the element. A heading above a list of cards is left out. */
function alike(element: Element): Row | null {
  const all = siblings(element);
  if (!all) return null;
  const { container, items } = all;
  let start = items.indexOf(element);
  let end = start + 1;
  while (items[start - 1] && similar(items[start - 1] as Element, element)) start--;
  while (items[end] && similar(items[end] as Element, element)) end++;
  return { container, items: items.slice(start, end) };
}

/** The row at exactly this level: similar neighbours, or all of them in a mixed row. */
export function rowOf(element: Element): Row | null {
  const row = alike(element);
  if (row && row.items.length > 1) return row;
  const all = siblings(element);
  return all && all.items.length > 1 ? all : null;
}

function* upwards(element: Element) {
  for (let item: Element | null = element; item; item = parent(item)) yield item;
}

/**
 * The item that was meant by a click on something inside it. Three similar neighbours are a
 * clearer sign of a row than two, such as two paragraphs inside a card.
 */
export function rowItemAt(element: Element): Element | null {
  const levels = [...upwards(element)].map((item) => ({
    item,
    size: alike(item)?.items.length ?? 0,
  }));
  const found = levels.find(({ size }) => size > 2) ?? levels.find(({ size }) => size > 1);
  return found?.item ?? levels.find(({ item }) => rowOf(item))?.item ?? null;
}

/** The next larger or smaller row. */
export function rowBeyond(item: Element, direction: "parent" | "child"): Element | null {
  if (direction === "parent") {
    const above = parent(item);
    return above && ([...upwards(above)].find(rowOf) ?? null);
  }
  let level = children(item);
  while (level.length) {
    const found = level.find(rowOf);
    if (found) return found;
    level = level.flatMap(children);
  }
  return null;
}
