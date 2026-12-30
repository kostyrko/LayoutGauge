// The cards beside a measurement. Each one keeps its elements, so typing is never interrupted.
import type { Heading, Metric, MetricId, VerdictWords } from "../core/metrics.ts";
import { formatNumber, formatPx } from "../core/target.ts";
import type { BoxModel, Sides } from "./box-model.ts";
import { h, setText } from "./dom.ts";
import { type ActionId, shownKey } from "./keys.ts";
import type { Fact, LayoutFacts } from "./layout.ts";

export function button(action: ActionId, label: string, props: Record<string, string> = {}) {
  const key = shownKey(action);
  return h(
    "button",
    { type: "button", "data-do": action, title: `${label} (${key})`, ...props },
    label,
  );
}

/** A button that also shows its key, so people learn the shortcut while they use the mouse. */
export function keyButton(action: ActionId, label: string, props: Record<string, string> = {}) {
  const item = button(action, label, props);
  item.append(h("kbd", { "aria-hidden": "true" }, shownKey(action).replace("Shift ", "⇧")));
  return item;
}

export interface Picked {
  name: string;
  /** Empty when the element is missing. */
  size: string;
}

function pickedRow(letter: "A" | "B") {
  const name = h("span", { class: "name" });
  const size = h("span", { class: "size" });
  const change = h(
    "button",
    {
      type: "button",
      class: "plain",
      "data-do": `change-${letter.toLowerCase()}`,
      "aria-label": `Change ${letter}`,
      title: `Pick a different element ${letter}`,
    },
    "Change",
  );
  const element = h(
    "div",
    { class: "picked" },
    h("b", { class: letter.toLowerCase() }, letter),
    " ",
    name,
    " ",
    size,
    change,
  );
  return {
    element,
    change,
    update(view: Picked) {
      setText(name, view.name);
      setText(size, view.size);
    },
  };
}

export interface GapView extends Heading {
  a: Picked;
  b: Picked;
  notes: string;
  /** Null when an element is missing, so there is nothing to check or copy. */
  check: {
    metrics: Metric[];
    chosen: MetricId | null;
    align: boolean;
    verdict: ({ kind: "pass" | "fail" | "wait" } & VerdictWords) | null;
    /** The page path that a saved check would hold. Null before there is a result. */
    path: string | null;
  } | null;
}

/** The target field with its verdict. `prefix` keeps the ids of two cards apart. */
export function targetForm(prefix = "") {
  const id = (name: string) => (prefix ? `${prefix}-${name}` : name);
  const input = h("input", {
    id: id("target"),
    placeholder: "16±1",
    autocomplete: "off",
    spellcheck: "false",
    "aria-describedby": id("verdict"),
  });
  const form = h(
    "div",
    { class: "row target" },
    h("label", { for: id("target") }, "Target"),
    h("span", { class: "field" }, input, h("span", { class: "unit" }, "px")),
    h("button", { type: "button", class: "main", "data-do": "apply" }, "Check"),
  );
  const title = h("div", { class: "title" });
  const detail = h("div");
  const verdict = h("div", { id: id("verdict"), class: "verdict" }, title, " ", detail);
  function showVerdict(view: ({ kind: "pass" | "fail" | "wait" } & VerdictWords) | null) {
    verdict.hidden = !view;
    if (!view) return;
    verdict.className = `verdict ${view.kind}`;
    setText(title, view.title);
    setText(detail, view.detail);
  }
  return { form, input, verdict, showVerdict };
}

export function gapCard() {
  const views = {
    distance: h("button", { type: "button", "data-do": "distance" }, "Distance"),
    alignment: h("button", { type: "button", "data-do": "alignment" }, "Alignment"),
  };
  const switcher = h(
    "div",
    {
      class: "switcher",
      role: "group",
      "aria-label": "Compare",
      title: `Switch (${shownKey("align")})`,
    },
    views.distance,
    views.alignment,
  );
  const value = h("span", { class: "value" });
  const words = h("span");
  const heading = h("div", { class: "big" }, value, " ", words);
  const caption = h("div", { class: "quiet" });
  const first = pickedRow("A");
  const second = pickedRow("B");
  const notes = h("div", { class: "quiet" });
  const choices = h("div", { class: "choices", role: "radiogroup", "aria-label": "What to check" });
  const { form, input, verdict, showVerdict } = targetForm();
  const path = h("div", { class: "quiet" });
  const repeat = h(
    "div",
    { class: "repeat" },
    path,
    h(
      "div",
      { class: "row actions" },
      keyButton("copy-check", "Copy saved check"),
      keyButton("copy-playwright", "Copy for Playwright"),
    ),
  );
  const actions = h(
    "div",
    { class: "row actions" },
    keyButton("copy", "Copy result"),
    keyButton("copy-ai", "Copy for AI"),
    keyButton("screenshot", "Screenshot"),
    keyButton("new", "New", { class: "plain" }),
  );
  const element = h(
    "div",
    { class: "card", role: "group", "aria-label": "Measured gap" },
    switcher,
    heading,
    caption,
    choices,
    h("div", { class: "pair" }, first.element, second.element),
    notes,
    form,
    verdict,
    actions,
    repeat,
  );
  let choicesKey = "";

  function update(view: GapView) {
    setText(value, view.value ?? "");
    value.hidden = view.value === null;
    setText(words, view.text);
    setText(caption, view.caption);
    caption.hidden = !view.caption;
    first.update(view.a);
    second.update(view.b);
    setText(notes, view.notes);
    notes.hidden = !view.notes;
    const { check } = view;
    switcher.hidden = !check;
    first.change.hidden = !check;
    second.change.hidden = !check;
    form.hidden = !check;
    actions.hidden = !check;
    choices.hidden = !check || check.metrics.length < 2;
    showVerdict(check?.verdict ?? null);
    repeat.hidden = !check?.path;
    setText(path, check?.path ? `To repeat this check. Page path: ${check.path}` : "");
    if (!check) return;

    const key = JSON.stringify([check.metrics.map(({ id, value }) => [id, value]), check.chosen]);
    if (key !== choicesKey) {
      choicesKey = key;
      const focused = (choices.getRootNode() as ShadowRoot).activeElement;
      const focusedId = focused && choices.contains(focused) && focused.getAttribute("data-choose");
      choices.replaceChildren(
        ...check.metrics.map((metric) =>
          h(
            "button",
            {
              type: "button",
              role: "radio",
              "aria-checked": String(metric.id === check.chosen),
              "data-choose": metric.id,
            },
            h("span", {}, metric.label),
            " ",
            h("b", {}, formatNumber(metric.value)),
          ),
        ),
      );
      if (focusedId) {
        choices.querySelector<HTMLElement>(`[data-choose="${focusedId}"]`)?.focus();
      }
    }
    views.distance.setAttribute("aria-pressed", String(!check.align));
    views.alignment.setAttribute("aria-pressed", String(check.align));
  }
  return { element, input, update };
}

export interface ElementView {
  size: string;
  name: string;
  note: string;
  facts: Fact[];
  spacing: BoxModel | null;
  layout: LayoutFacts | null;
  hasLayout: boolean;
}

const list = (facts: Fact[]) =>
  h("dl", {}, ...facts.flatMap(([name, value]) => [h("dt", {}, name), h("dd", {}, value)]));

const sidesText = ({ top, right, bottom, left }: Sides) =>
  `top ${formatNumber(top)}, right ${formatNumber(right)}, bottom ${formatNumber(bottom)}, left ${formatNumber(left)}`;

function spacingSection(model: BoxModel) {
  const row = (name: string, color: string, value: string) => [
    h("dt", { class: "key", style: `--color: ${color}` }, name),
    h("dd", {}, value),
  ];
  const { width, height } = model.content;
  return h(
    "div",
    { class: "spacing" },
    h(
      "dl",
      {},
      ...row("Margin", "#f6a755", sidesText(model.margin)),
      ...row("Border", "#fdd663", sidesText(model.border)),
      ...row("Padding", "#81c995", sidesText(model.padding)),
      ...row("Content", "#8ab4f8", `${formatNumber(width)} × ${formatPx(height)}`),
      h("dt", {}, "box-sizing"),
      h("dd", {}, model.boxSizing),
    ),
    ...(model.note ? [h("div", { class: "quiet" }, model.note)] : []),
  );
}

function layoutSection({ container, item }: LayoutFacts) {
  const section = h("div", { class: "layout" });
  if (container) section.append(h("h3", {}, "Places its children"), list(container));
  if (item) section.append(h("h3", {}, `Placed by ${item.parent}`), list(item.facts));
  return section;
}

export function elementCard() {
  const heading = h("div", { class: "big" });
  const picked = pickedRow("A");
  picked.change.hidden = true;
  const notes = h("div", { class: "quiet" });
  const details = h("div");
  const spacing = keyButton("spacing", "Spacing");
  const layout = keyButton("layout", "Flex and grid");
  const copy = h(
    "div",
    { class: "row actions" },
    keyButton("copy", "Copy size"),
    keyButton("copy-ai", "Copy for AI"),
    keyButton("screenshot", "Screenshot"),
  );
  const toggles = h("div", { class: "row" }, spacing, layout);
  const element = h(
    "div",
    { class: "card element", role: "group", "aria-label": "Element details" },
    heading,
    notes,
    h("div", { class: "pair" }, picked.element),
    details,
    toggles,
    copy,
  );

  function update(view: ElementView) {
    setText(heading, view.size);
    picked.update({ name: view.name, size: "" });
    setText(notes, view.note);
    notes.hidden = !view.note;
    const lost = view.facts.length === 0;
    toggles.hidden = lost;
    copy.hidden = lost;
    details.replaceChildren(
      ...(lost ? [] : [list(view.facts)]),
      ...(view.spacing ? [spacingSection(view.spacing)] : []),
      ...(view.layout ? [layoutSection(view.layout)] : []),
    );
    spacing.setAttribute("aria-pressed", String(!!view.spacing));
    layout.setAttribute("aria-pressed", String(!!view.layout));
    layout.hidden = !view.hasLayout;
  }
  return { element, update };
}

export function drawCard() {
  const heading = h("div", { class: "big" });
  const facts = h("div");
  const element = h(
    "div",
    { class: "card", role: "group", "aria-label": "Drawn shape" },
    heading,
    facts,
    h(
      "div",
      { class: "row actions" },
      keyButton("copy", "Copy size"),
      keyButton("screenshot", "Screenshot"),
      keyButton("new", "Clear", { class: "plain" }),
    ),
  );
  return {
    element,
    update(title: string, lines: string[]) {
      setText(heading, title);
      facts.replaceChildren(...lines.map((line) => h("div", {}, line)));
    },
  };
}
