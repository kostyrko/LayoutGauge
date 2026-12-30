type Props = Record<string, string | boolean>;

/** Creates an element without parsing HTML, which strict pages forbid. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  setProps(element, props);
  element.append(...children);
  return element;
}

export function s(tag: string, props: Props = {}, ...children: (Node | string)[]): SVGElement {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  setProps(element, props);
  element.append(...children);
  return element;
}

function setProps(element: Element, props: Props) {
  for (const [name, value] of Object.entries(props)) {
    // A style attribute can be blocked by the page's security policy. The style object can't.
    if (name === "style" && element instanceof HTMLElement) element.style.cssText = String(value);
    else if (value === true) element.setAttribute(name, "");
    else if (value !== false) element.setAttribute(name, value);
  }
}

/** Changes text only when it differs, so screen readers and selections are left alone. */
export function setText(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}
