// The cards beside a measurement. Each one keeps its elements, so typing is never interrupted.
import type { Metric, MetricId } from "../core/metrics.ts";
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

const names = () => {
  const a = h("span");
  const b = h("span");
  const second = h("span", {}, "  ", h("b", { class: "b" }, "B"), " ", b);
  const element = h("div", { class: "names" }, h("b", { class: "a" }, "A"), " ", a, second);
  return { a, b, second, element };
};

export interface GapView {
  heading: string;
  a: string;
  b: string;
  notes: string;
  /** Null when an element is missing, so there is nothing to check or copy. */
  check: {
    metrics: Metric[];
    chosen: MetricId | null;
    align: boolean;
    verdict: { kind: "pass" | "fail" | "wait"; text: string } | null;
  } | null;
}

export function gapCard() {
  const heading = h("div", { class: "big" });
  const label = names();
  const notes = h("div", { class: "quiet" });
  const choices = h("div", { class: "row", role: "radiogroup", "aria-label": "What to check" });
  const input = h("input", {
    id: "target",
    placeholder: "16±1",
    autocomplete: "off",
    spellcheck: "false",
    "aria-describedby": "verdict",
  });
  const form = h(
    "div",
    { class: "row target" },
    h("label", { for: "target" }, "Target"),
    input,
    "px",
    h("button", { type: "button", class: "main", "data-do": "apply" }, "Check"),
  );
  const verdict = h("div", { id: "verdict", class: "verdict" });
  const align = button("align", "Alignment");
  const actions = h(
    "div",
    { class: "row" },
    button("copy", "Copy result"),
    button("copy-ai", "Copy for AI"),
    align,
    button("new", "New"),
  );
  const element = h(
    "div",
    { class: "card", role: "group", "aria-label": "Measured gap" },
    heading,
    label.element,
    notes,
    choices,
    form,
    verdict,
    actions,
  );
  let choicesKey = "";

  function update(view: GapView) {
    setText(heading, view.heading);
    setText(label.a, view.a);
    setText(label.b, view.b);
    setText(notes, view.notes);
    notes.hidden = !view.notes;
    const { check } = view;
    form.hidden = !check;
    actions.hidden = !check;
    choices.hidden = !check || check.metrics.length < 2;
    verdict.hidden = !check?.verdict;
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
            `${metric.label} ${formatNumber(metric.value)}`,
          ),
        ),
      );
      if (focusedId) {
        choices.querySelector<HTMLElement>(`[data-choose="${focusedId}"]`)?.focus();
      }
    }
    setText(align, check.align ? "Distance" : "Alignment");
    if (check.verdict) {
      verdict.className = `verdict ${check.verdict.kind}`;
      setText(verdict, check.verdict.text);
    }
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
  const label = names();
  label.second.hidden = true;
  const notes = h("div", { class: "quiet" });
  const details = h("div");
  const spacing = button("spacing", "Spacing");
  const layout = button("layout", "Flex and grid");
  const copy = h(
    "div",
    { class: "row" },
    button("copy", "Copy size"),
    button("copy-ai", "Copy for AI"),
  );
  const toggles = h("div", { class: "row" }, spacing, layout);
  const element = h(
    "div",
    { class: "card", role: "group", "aria-label": "Element details" },
    heading,
    label.element,
    notes,
    details,
    toggles,
    copy,
  );

  function update(view: ElementView) {
    setText(heading, view.size);
    setText(label.a, view.name);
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
    h("div", { class: "row" }, button("copy", "Copy size"), button("new", "Clear")),
  );
  return {
    element,
    update(title: string, lines: string[]) {
      setText(heading, title);
      facts.replaceChildren(...lines.map((line) => h("div", {}, line)));
    },
  };
}
