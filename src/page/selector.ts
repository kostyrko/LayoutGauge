import type { ElementInfo } from "../core/report.ts";
import { boxKind, nameOf, testIdOf } from "./elements.ts";

/** Steps from a shadow host into its open shadow root. */
export const SHADOW_STEP = " >>> ";

type Root = Document | ShadowRoot;

const quote = (value: string) =>
  /[\p{Cc}]/u.test(value) ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&");

/** Ids with long numbers or framework marks usually change on every build or reload. */
const looksGenerated = (id: string) => /\d{4,}|[:«»]|^(radix|headlessui|react|mui)-/i.test(id);

function ownName(element: Element): string | null {
  const testId = testIdOf(element);
  if (testId) return `[${testId.attribute}="${quote(testId.value)}"]`;
  return element.id && !looksGenerated(element.id) ? `#${CSS.escape(element.id)}` : null;
}

function step(element: Element): string {
  const tag = CSS.escape(element.localName);
  const siblings = [...(element.parentNode?.children ?? [])];
  const sameTag = siblings.filter((item) => item.localName === element.localName);
  return sameTag.length > 1 ? `${tag}:nth-of-type(${sameTag.indexOf(element) + 1})` : tag;
}

const finds = (root: Root, selector: string, element: Element) => {
  const found = root.querySelectorAll(selector);
  return found.length === 1 && found[0] === element;
};

function withinRoot(root: Root, element: Element): string {
  const own = ownName(element);
  if (own && finds(root, own, element)) return own;

  const path: string[] = [];
  for (let current: Element | null = element; current; current = current.parentElement) {
    const name = ownName(current);
    if (current !== element && name) {
      // A repeated card with a named part: [data-testid="card-2"] [data-testid="price"]
      const short = own && `${name} ${own}`;
      if (short && finds(root, short, element)) return short;
      const anchored = [name, ...path].join(" > ");
      if (finds(root, anchored, element)) return anchored;
    }
    path.unshift(step(current));
    const plain = path.join(" > ");
    if (finds(root, plain, element)) return plain;
  }
  return path.join(" > ");
}

export function selectorFor(element: Element): string {
  const root = element.getRootNode();
  if (root instanceof ShadowRoot) {
    return `${selectorFor(root.host)}${SHADOW_STEP}${withinRoot(root, element)}`;
  }
  return withinRoot(document, element);
}

/** Every element the selector finds, following shadow steps. */
export function findAll(selector: string): Element[] {
  let roots: Root[] = [document];
  let found: Element[] = [];
  for (const part of selector.split(SHADOW_STEP)) {
    found = roots.flatMap((root) => [...root.querySelectorAll(part)]);
    roots = found.flatMap((element) => element.shadowRoot ?? []);
  }
  return found;
}

/** What a report says about an element. */
export function infoOf(element: Element): ElementInfo {
  const selector = selectorFor(element);
  return {
    name: nameOf(element),
    box: boxKind(element).name,
    selector,
    matches: findAll(selector).length,
  };
}
