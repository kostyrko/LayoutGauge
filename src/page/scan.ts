// The page scan: reads margins, padding and gaps, and lists what is off a chosen scale.
import type { Box } from "../core/geometry.ts";
import { asRelation, findGaps } from "../core/many.ts";
import {
  closest,
  describeFinding,
  describeScale,
  type Finding,
  findOffScale,
  parseScale,
  type Reading,
  type Scale,
  type SpacingSide,
} from "../core/scale.ts";
import { formatPx } from "../core/target.ts";
import { type BoxModel, overlayScale, readBoxModel, type Sides } from "./box-model.ts";
import { h, setText } from "./dom.ts";
import { boxOf, children, HOST_TAG, hasBox } from "./elements.ts";
import { shownKey } from "./keys.ts";
import { boxModelDrawing, distanceDrawing, outlineBox } from "./overlay.ts";
import { selectorFor } from "./selector.ts";

const SIDES = ["top", "right", "bottom", "left"] as const;
/** More than this is not read by anyone, and makes the panel slow. */
const LISTED = 100;
const OUTLINED = 200;

/** Every element of the page, looking inside open shadow roots. */
function* everyElement(root: Element | ShadowRoot): Generator<Element> {
  for (const element of root.children) {
    // A drawing's inner shapes have no spacing.
    if (element.localName === HOST_TAG || element instanceof SVGElement) continue;
    yield element;
    if (element.shadowRoot) yield* everyElement(element.shadowRoot);
    yield* everyElement(element);
  }
}

/** Elements that take up space. Text for screen readers only is kept in a box of 1 px. */
function isShown(element: Element) {
  if (!element.checkVisibility({ visibilityProperty: true })) return false;
  const { width, height } = element.getBoundingClientRect();
  return width > 1 || height > 1;
}

const nameOfGroup = (element: Element) => {
  const [first] = element.classList;
  return first ? `${element.localName}.${first}` : element.localName;
};

/** Only lengths. `auto` centres an element, and a percentage follows the page's width. */
function length(styles: StylePropertyMapReadOnly, property: string): number {
  const value = styles.get(property);
  return value instanceof CSSUnitValue && value.unit === "px" ? value.value : 0;
}

/** The directions in which a gap separates something. */
function gapSides(element: Element, display: string, styles: StylePropertyMapReadOnly) {
  if (!/(flex|grid)$/.test(display) || children(element).length < 2) return [];
  const wraps = !display.endsWith("flex") || String(styles.get("flex-wrap")) !== "nowrap";
  if (wraps) return ["row", "column"] as const;
  return String(styles.get("flex-direction")).startsWith("column")
    ? (["row"] as const)
    : (["column"] as const);
}

function* readSpacing(element: Element): Generator<Reading<Element>> {
  const styles = element.computedStyleMap();
  const display = String(styles.get("display"));
  const name = nameOfGroup(element);
  const read = (kind: Reading<Element>["kind"], side: SpacingSide, property: string) => ({
    ...{ element, name, kind, side },
    value: length(styles, property),
  });
  for (const side of SIDES) {
    const vertical = side === "top" || side === "bottom";
    // These margins have no effect.
    const ignored = /^table-(?!caption)/.test(display) || (display === "inline" && vertical);
    if (!ignored) yield read("margin", side, `margin-${side}`);
    yield read("padding", side, `padding-${side}`);
  }
  for (const side of gapSides(element, display, styles)) yield read("gap", side, `${side}-gap`);
}

export function scanPage(scale: Scale) {
  let checked = 0;
  function* readings() {
    for (const element of everyElement(document.documentElement)) {
      if (!isShown(element)) continue;
      checked++;
      yield* readSpacing(element);
    }
  }
  const findings = findOffScale(readings(), scale);
  return { findings, checked };
}

/** Colours the exact space that a finding is about. */
function spacingDrawing(element: Element, finding: Finding<Element>): SVGElement[] {
  const box = boxOf(element);
  if (finding.kind === "gap") {
    const items = children(element).map(boxOf);
    const wanted = finding.sides.map((side) => (side === "row" ? "y" : "x"));
    return findGaps(items)
      .filter(({ axis, value }) => value > 0 && wanted.includes(axis))
      .slice(0, OUTLINED)
      .flatMap((gap) => distanceDrawing(items[gap.a] as Box, items[gap.b] as Box, asRelation(gap)));
  }
  const scale = overlayScale(element);
  if (!scale) return [];
  const model = readBoxModel(element);
  const only = (sides: Sides): Sides => ({
    top: finding.sides.includes("top") ? sides.top : 0,
    right: finding.sides.includes("right") ? sides.right : 0,
    bottom: finding.sides.includes("bottom") ? sides.bottom : 0,
    left: finding.sides.includes("left") ? sides.left : 0,
  });
  const shown: BoxModel = { ...model, margin: only(model.margin), padding: only(model.padding) };
  const [margin, , padding] = boxModelDrawing(box, shown, scale);
  const area = finding.kind === "margin" ? margin : padding;
  return area ? [area] : [];
}

const plural = (count: number, thing: string) => `${count} ${thing}${count === 1 ? "" : "s"}`;

interface ScannerOptions {
  announce(text: string): void;
  /** Called with a scale that could be read, so that it can be remembered. */
  onScale(text: string): void;
}

export function createScanner({ announce, onScale }: ScannerOptions) {
  const input = h("input", {
    id: "scale",
    autocomplete: "off",
    spellcheck: "false",
    "aria-describedby": "scale-help",
  });
  const summary = h("div", { class: "big" });
  const about = h("div", { id: "scale-help", class: "quiet" });
  const list = h("div", { class: "found", role: "group", "aria-label": "Spacing off the scale" });
  const restore = h("button", { type: "button", class: "plain", "data-scan": "restore" });
  const copy = h("button", { type: "button", "data-do": "copy" }, "Copy list");
  const copyAi = h("button", { type: "button", "data-do": "copy-ai" }, "Copy for AI");
  const element = h(
    "div",
    { class: "panel scan", role: "dialog", "aria-label": "Page scan", tabindex: "-1" },
    summary,
    h(
      "div",
      { class: "row target" },
      h("label", { for: "scale" }, "Scale"),
      h("span", { class: "field" }, input, h("span", { class: "unit" }, "px")),
      h("button", { type: "button", class: "main", "data-scan": "again" }, "Scan again"),
    ),
    about,
    list,
    h(
      "div",
      { class: "row" },
      ...[copy, copyAi, restore],
      h(
        "button",
        { type: "button", class: "plain", "data-do": "scan", title: `Close (${shownKey("scan")})` },
        "Close",
      ),
    ),
  );
  element.hidden = true;

  let on = false;
  let scale: Scale | null = null;
  let findings: Finding<Element>[] = [];
  let checked = 0;
  let selected: string | null = null;
  /** Which of the selected finding's elements is shown. */
  let index = 0;
  const hidden = new Set<string>();

  const listed = () => findings.filter(({ key }) => !hidden.has(key));
  const current = () => findings.find(({ key }) => key === selected) ?? null;
  const shownElements = (finding: Finding<Element>) =>
    finding.elements.filter((item) => item.isConnected && hasBox(item));

  function scan() {
    const parsed = parseScale(input.value);
    if (!parsed.ok) {
      setText(about, parsed.message);
      about.classList.add("problem");
      announce(parsed.message);
      input.focus();
      return;
    }
    scale = parsed.scale;
    onScale(input.value.trim());
    ({ findings, checked } = scanPage(scale));
    if (!current()) select(null);
    render();
    announce(summary.textContent ?? "");
  }

  function select(key: string | null) {
    selected = key;
    index = 0;
  }

  function show() {
    const finding = current();
    const target = finding && shownElements(finding)[index];
    if (finding && !target) announce("This element is gone or hidden now. Scan the page again.");
    target?.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
  }

  function row(finding: Finding<Element>, limits: Scale) {
    const { key, name, elements, value } = finding;
    const isSelected = key === selected;
    const total = elements.length;
    const item = h(
      "button",
      {
        type: "button",
        "data-scan": "select",
        "data-key": key,
        "aria-pressed": String(isSelected),
      },
      h("b", {}, describeFinding(finding)),
      h(
        "span",
        {},
        `${name}${total > 1 ? ` × ${total}` : ""}. On the scale: ${closest(value, limits)} px`,
      ),
    );
    if (!isSelected) return [item];
    const step = (action: string, label: string, sign: string) =>
      h("button", { type: "button", "data-scan": action, "aria-label": label, title: label }, sign);
    const steps = [
      step("previous", "Previous element", "‹"),
      h("output", {}, `${index + 1} of ${total}`),
      step("next", "Next element", "›"),
    ];
    return [
      item,
      h(
        "div",
        { class: "row steps" },
        ...(total > 1 ? steps : []),
        h("button", { type: "button", class: "plain", "data-scan": "hide" }, "Hide this finding"),
      ),
    ];
  }

  function render() {
    if (!scale) return;
    const limits = scale;
    const shown = listed();
    about.classList.remove("problem");
    setText(
      about,
      `Compared with ${describeScale(limits)}. ${plural(checked, "element")} read. For other sizes, type a list such as 4, 8, 16.`,
    );
    setText(
      summary,
      shown.length ? `${plural(shown.length, "spacing")} off the scale` : "Nothing off the scale",
    );
    const active = (element.getRootNode() as ShadowRoot).activeElement;
    const focused = active && list.contains(active) ? (active as HTMLElement).dataset : null;
    const { scan: action, key } = { ...focused };
    const place = list.scrollTop;
    list.replaceChildren(
      ...shown.slice(0, LISTED).flatMap((finding) => row(finding, limits)),
      ...(shown.length > LISTED
        ? [h("div", { class: "quiet" }, `${shown.length - LISTED} more are not listed.`)]
        : []),
    );
    list.hidden = !shown.length;
    list.scrollTop = place;
    if (action) {
      const same = [...list.querySelectorAll<HTMLElement>("button")].find(
        ({ dataset }) => dataset.scan === action && dataset.key === key,
      );
      (same ?? element).focus({ preventScroll: true });
    }
    copy.hidden = !shown.length;
    copyAi.hidden = !shown.length;
    restore.hidden = !hidden.size;
    setText(restore, `Show ${hidden.size} hidden`);
  }

  const actions: Record<string, (key: string) => void> = {
    again: scan,
    select(key) {
      select(key === selected ? null : key);
      show();
    },
    next: () => step(1),
    previous: () => step(-1),
    hide() {
      if (selected) hidden.add(selected);
      select(null);
    },
    restore: () => hidden.clear(),
  };

  function step(by: 1 | -1) {
    const total = current()?.elements.length ?? 1;
    index = (index + by + total) % total;
    show();
  }

  return {
    element,
    input,
    scan,
    isOn: () => on,
    turnOn(scaleText: string) {
      on = true;
      input.value = scaleText;
      scan();
    },
    turnOff() {
      on = false;
      select(null);
      hidden.clear();
      findings = [];
    },
    click({ dataset }: HTMLElement) {
      actions[dataset.scan ?? ""]?.(dataset.key ?? "");
      if (dataset.scan !== "again") render();
    },
    /** Esc first lets go of the finding. */
    clear() {
      if (!selected) return false;
      select(null);
      render();
      return true;
    },
    /** The element that has to be drawn again when it moves. */
    watched(): Element[] {
      const main = current()?.elements[index];
      return main ? [main] : [];
    },
    /** Outlines every element of the selected finding, and colours the one that is shown. */
    draw() {
      const finding = on ? current() : null;
      if (!finding) return null;
      const main = finding.elements[index];
      if (!main?.isConnected || !hasBox(main)) return null;
      const box = boxOf(main);
      const others = shownElements(finding).filter((item) => item !== main);
      const inWindow = others
        .map(boxOf)
        .filter(({ top, bottom }) => bottom > 0 && top < innerHeight)
        .slice(0, OUTLINED);
      return {
        box,
        label: `${finding.name}  ${formatPx(finding.value)} ${finding.kind}`,
        shapes: [
          ...inWindow.flatMap((item) => outlineBox(item, "a", true)),
          ...spacingDrawing(main, finding),
          ...outlineBox(box, "a"),
        ],
      };
    },
    report(viewport: { width: number; height: number }) {
      if (!on || !scale) return null;
      const limits = scale;
      const items = listed().map((finding) => ({
        text: describeFinding(finding),
        name: finding.name,
        count: finding.elements.length,
        closest: closest(finding.value, limits),
        selector: finding.elements[0] ? selectorFor(finding.elements[0]) : "",
      }));
      return { scale, checked, findings: items, viewport };
    },
  };
}
