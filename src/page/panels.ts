// The bottom bar and the windows that open on request.
import { describeColumns } from "../core/guides.ts";
import { NAME } from "../core/name.ts";
import { button } from "./cards.ts";
import { h, setText } from "./dom.ts";
import { KEY_GROUPS } from "./keys.ts";
import { OUTLINE_TYPES } from "./outline.ts";
import type { Guides } from "./settings.ts";

export interface BarView {
  mode: "gap" | "element" | "draw";
  tool: "box" | "line";
  hint: string;
  paused: boolean;
  outlined: boolean;
  guides: boolean;
}

export function bottomBar() {
  const modes = {
    gap: button("gap", "Gap"),
    element: button("element", "Element"),
    draw: button("draw", "Draw"),
  };
  const hint = h("span", { class: "hint" });
  const guides = button("guides", "Guides", { "data-do": "guides" });
  const outline = button("outline", "Outline");
  const pause = button("pause", "Pause");
  const element = h(
    "div",
    { class: "bar", role: "toolbar", "aria-label": NAME },
    ...Object.values(modes),
    hint,
    guides,
    outline,
    pause,
    button("help", "?", { "aria-label": "Help" }),
    h("button", { type: "button", "data-do": "close", "aria-label": `Close ${NAME}` }, "×"),
  );
  return {
    element,
    update(view: BarView) {
      for (const [mode, item] of Object.entries(modes)) {
        item.setAttribute("aria-pressed", String(mode === view.mode));
        item.hidden = view.paused;
      }
      setText(modes.draw, view.mode === "draw" ? `Draw ${view.tool}` : "Draw");
      setText(hint, view.hint);
      guides.setAttribute("aria-pressed", String(view.guides));
      outline.setAttribute("aria-pressed", String(view.outlined));
      guides.hidden = view.paused;
      outline.hidden = view.paused;
      setText(pause, view.paused ? "Continue" : "Pause");
    },
  };
}

const closeButton = () => h("button", { type: "button", "data-do": "back" }, "Close");

export const helpPanel = () =>
  h(
    "div",
    {
      class: "panel help",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": `${NAME} help`,
      tabindex: "-1",
    },
    h("h2", {}, "Measure and check spacing"),
    h(
      "p",
      {},
      "Click two elements, type a target such as 16±1, and press Enter. Distances are in CSS pixels.",
    ),
    h(
      "div",
      { class: "groups" },
      ...KEY_GROUPS.map(({ title, keys }) =>
        h(
          "section",
          {},
          h("h3", {}, title),
          h(
            "dl",
            {},
            ...keys.flatMap(({ shown, text }) => [h("dt", {}, shown), h("dd", {}, text)]),
          ),
        ),
      ),
    ),
    closeButton(),
  );

export function copyPanel() {
  const field = h("textarea", { readonly: true, "aria-label": "Text to copy" });
  const element = h(
    "div",
    {
      class: "panel",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "Copy by hand",
      tabindex: "-1",
    },
    h("h2", {}, "This page blocked copying"),
    h("div", {}, "The text is selected. Press Ctrl+C, or ⌘C on a Mac."),
    field,
    h("div", { class: "row" }, closeButton()),
  );
  return { element, field };
}

export function guidesPanel() {
  const number = (path: string, label: string, min: number, max: number) =>
    h(
      "label",
      {},
      label,
      h("input", {
        type: "number",
        "data-guide": path,
        min: String(min),
        max: String(max),
        step: "any",
        required: true,
      }),
    );
  const toggle = (action: string, label: string) => {
    const box = h("input", { type: "checkbox", "data-toggle": action });
    return { box, label: h("label", { class: "switch" }, box, label) };
  };
  const columns = toggle("columns", "Columns");
  const baseline = toggle("baseline", "Baseline rows");
  const width = h("div", { class: "quiet" });
  const element = h(
    "div",
    { class: "panel guides", role: "dialog", "aria-label": "Guides", tabindex: "-1" },
    h("h2", {}, "Guides"),
    columns.label,
    number("columns.count", "Number of columns", 1, 100),
    number("columns.gutter", "Gutter, px", 0, 1000),
    number("columns.margin", "Outer margins, px", 0, 5000),
    number("columns.opacity", "Opacity, %", 5, 100),
    width,
    baseline.label,
    number("baseline.row", "Row height, px", 2, 1000),
    number("baseline.offset", "Offset from top, px", -5000, 5000),
    h("div", { class: "quiet" }, "Remembered for this site, on this computer only."),
    h(
      "div",
      { class: "row" },
      closeButton(),
      h("button", { type: "button", "data-do": "forget" }, "Clear all saved settings"),
    ),
  );
  return {
    element,
    update(guides: Guides, shown: { columns: boolean; baseline: boolean }, pageWidth: number) {
      columns.box.checked = shown.columns;
      baseline.box.checked = shown.baseline;
      setText(width, describeColumns(pageWidth, guides.columns));
      const values: Record<string, number> = {
        "columns.count": guides.columns.count,
        "columns.gutter": guides.columns.gutter,
        "columns.margin": guides.columns.margin,
        "columns.opacity": guides.columns.opacity,
        "baseline.row": guides.baseline.row,
        "baseline.offset": guides.baseline.offset,
      };
      const focused = (element.getRootNode() as ShadowRoot).activeElement;
      for (const input of element.querySelectorAll<HTMLInputElement>("[data-guide]")) {
        if (input !== focused) input.value = String(values[input.dataset.guide ?? ""] ?? "");
      }
    },
  };
}

export const outlineLegend = () =>
  h(
    "div",
    { class: "legend", role: "group", "aria-label": "Outline colours" },
    ...OUTLINE_TYPES.map(({ name, color, line }) =>
      h("div", { class: line, style: `--color: ${color}; --line: ${line}` }, name),
    ),
  );
