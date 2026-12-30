// The card for many gaps with one target.
import type { AxisFilter } from "../core/many.ts";
import type { VerdictWords } from "../core/metrics.ts";
import { keyButton, targetForm } from "./cards.ts";
import { h, setText } from "./dom.ts";

export interface RowView {
  /** Null when the items are gone. */
  gaps: number | null;
  text: string;
  caption: string;
  item: string;
  container: string;
  filter: AxisFilter;
  /** Gaps in each direction. */
  across: number;
  down: number;
  verdict: ({ kind: "pass" | "fail" | "wait" } & VerdictWords) | null;
  off: { number: number; text: string; between: string }[];
  /** The gap that is shown on the page. */
  shown: number | null;
}

export function rowCard() {
  const value = h("span", { class: "value" });
  const words = h("span");
  const caption = h("div", { class: "quiet" });
  const item = h("div", { class: "name" });
  const container = h("div", { class: "quiet" });
  const filters = (["all", "x", "y"] as const).map((filter) => {
    const amount = h("b");
    const label = { all: "All", x: "Across", y: "Down" }[filter];
    const element = h(
      "button",
      { type: "button", role: "radio", "data-do": `gaps-${filter}` },
      h("span", {}, label),
      " ",
      amount,
    );
    return { filter, element, amount };
  });
  const choices = h(
    "div",
    { class: "choices", role: "radiogroup", "aria-label": "Gaps to check" },
    ...filters.map(({ element }) => element),
  );
  const { form, input, verdict, showVerdict } = targetForm("row");
  const list = h("div", { class: "found", role: "group", "aria-label": "Gaps that are off" });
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
    { class: "card", role: "group", "aria-label": "Gaps in a row" },
    h("div", { class: "big" }, value, " ", words),
    caption,
    choices,
    h("div", { class: "pair" }, item, container),
    form,
    verdict,
    list,
    actions,
  );
  let listed = "";

  function update(view: RowView) {
    const lost = view.gaps === null;
    setText(value, lost ? "" : String(view.gaps));
    value.hidden = lost;
    setText(words, view.text);
    setText(caption, view.caption);
    caption.hidden = !view.caption;
    setText(item, view.item);
    setText(container, view.container);
    container.hidden = !view.container;
    choices.hidden = lost || !view.across || !view.down;
    const amounts = { all: view.across + view.down, x: view.across, y: view.down };
    for (const { filter, element: option, amount } of filters) {
      option.setAttribute("aria-checked", String(filter === view.filter));
      setText(amount, String(amounts[filter]));
    }
    form.hidden = lost;
    actions.hidden = lost;
    showVerdict(lost ? null : view.verdict);
    list.hidden = lost || !view.off.length;

    const key = JSON.stringify(view.off);
    if (key !== listed) {
      listed = key;
      const active = (list.getRootNode() as ShadowRoot).activeElement;
      const focused = active && list.contains(active) ? active.getAttribute("data-gap") : null;
      list.replaceChildren(
        ...view.off.map(({ number, text, between }) =>
          h(
            "button",
            { type: "button", "data-do": "show-gap", "data-gap": String(number) },
            h("b", {}, text),
            h("span", {}, `Gap ${number}, ${between}`),
          ),
        ),
      );
      if (focused) list.querySelector<HTMLElement>(`[data-gap="${focused}"]`)?.focus();
    }
    for (const button of list.children) {
      button.setAttribute(
        "aria-pressed",
        String(button.getAttribute("data-gap") === String(view.shown)),
      );
    }
  }
  return { element, input, update };
}
