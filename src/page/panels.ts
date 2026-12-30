// The bottom bar and the windows that open on request.
import { describeColumns } from "../core/guides.ts";
import { GUIDE_URL, NAME } from "../core/name.ts";
import { button } from "./cards.ts";
import { h, s, setText } from "./dom.ts";
import { KEY_GROUPS, shownKey } from "./keys.ts";
import { OUTLINE_TYPES } from "./outline.ts";
import type { Guides } from "./settings.ts";

export interface BarView {
  mode: "gap" | "row" | "element" | "draw" | "off";
  tool: "box" | "line";
  hint: string;
  /** The tool under the pointer or with the focus. Its explanation replaces the hint. */
  described: string | null;
  paused: boolean;
  outlined: boolean;
  guides: boolean;
  crosshair: boolean;
  magnifier: boolean;
  zoom: number;
  scan: boolean;
}

interface Tool {
  label: string;
  about: string;
  key: string;
  /** Path on a 20 × 20 grid. */
  icon: string;
}

const TOOLS = {
  gap: {
    label: "Gap",
    about: "Click two elements to measure the space between them.",
    key: shownKey("gap"),
    icon: "M2 4h3v12H2zM15 4h3v12h-3zM7.5 10h5M7.5 7.5v5M12.5 7.5v5",
  },
  row: {
    label: "Row",
    about: "Click one item of a row, list or grid to check every gap in it.",
    key: shownKey("row"),
    icon: "M1.5 5h3.4v10H1.5zM8.3 5h3.4v10H8.3zM15.1 5h3.4v10h-3.4zM4.9 10h3.4M11.7 10h3.4",
  },
  element: {
    label: "Element",
    about: "Click one element to see its size, position and spacing.",
    key: shownKey("element"),
    icon: "M3 3h11v7M3 3v11h6M10 9.5l7.5 2.8-3.3 1.5-1.5 3.4z",
  },
  box: {
    label: "Box",
    about: "Drag to draw a box and see its width and height.",
    key: shownKey("box"),
    icon: "M3 6V3h3M14 3h3v3M17 14v3h-3M6 17H3v-3M9 3h2M9 17h2M3 9v2M17 9v2",
  },
  line: {
    label: "Line",
    about: "Drag between two points to see the length. Shift keeps it straight.",
    key: shownKey("line"),
    icon: "M5.2 14.8l9.6-9.6M2.5 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M14.5 4a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0",
  },
  crosshair: {
    label: "Crosshair",
    about: "Lines across and down the whole window, to check both directions at once.",
    key: shownKey("crosshair"),
    icon: "M10 1.5v17M1.5 10h17M5.5 10a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0",
  },
  magnifier: {
    label: "Magnifier",
    about: "Enlarge the page around the pointer. It works together with the other tools.",
    key: shownKey("magnifier"),
    icon: "M3 8.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0M12.6 12.6L17.5 17.5M8.5 6.3v4.4M6.3 8.5h4.4",
  },
  "toggle-guides": {
    label: "Guides",
    about: "Lay a column grid or baseline rows over the page.",
    key: shownKey("columns"),
    icon: "M3 3h3v14H3zM8.5 3h3v14h-3zM14 3h3v14h-3z",
  },
  outline: {
    label: "Outlines",
    about: "Outline every element on the page, coloured by type.",
    key: shownKey("outline"),
    icon: "M2.5 3h15v14h-15zM5.5 6h9v3h-9zM5.5 12h3.5v2H5.5zM11.5 12h3v2h-3z",
  },
  scan: {
    label: "Scan",
    about: "List the margins, padding and gaps on this page that are off your spacing scale.",
    key: shownKey("scan"),
    icon: "M3 6.5V3h3.5M13.5 3H17v3.5M17 13.5V17h-3.5M6.5 17H3v-3.5M6.5 7h7M6.5 10h7M6.5 13h4",
  },
  pause: {
    label: "Pause",
    about: "Use the page for a moment and keep your measurement.",
    key: shownKey("pause"),
    icon: "M7 4v12M13 4v12",
  },
  help: {
    label: "Help",
    about: "See every tool and key.",
    key: shownKey("help"),
    icon: "M7 7.5a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M10 15.8v.1",
  },
  close: {
    label: "Close",
    about: `Close ${NAME}. Click its icon in Chrome to open it again.`,
    key: "",
    icon: "M5 5l10 10M15 5L5 15",
  },
} satisfies Record<string, Tool>;
type ToolId = keyof typeof TOOLS;

const CONTINUE_ICON = "M6.5 4l9 6-9 6z";
const isTool = (id: string | null): id is ToolId => !!id && id in TOOLS;

function toolButton(id: ToolId) {
  const { label, about, icon } = TOOLS[id];
  const path = s("path", { d: icon });
  const text = h("span", { class: "label" }, label);
  const element = h(
    "button",
    { type: "button", class: "tool", "data-do": id, "data-about": id, "aria-description": about },
    s("svg", { class: "icon", viewBox: "0 0 20 20", "aria-hidden": "true" }, path),
    text,
  );
  return { element, path, text };
}

export function bottomBar(canMagnify: boolean) {
  const buttons = Object.fromEntries(
    Object.keys(TOOLS).map((id) => [id, toolButton(id as ToolId)]),
  ) as Record<ToolId, ReturnType<typeof toolButton>>;
  const group = (label: string, ...ids: ToolId[]) =>
    h(
      "div",
      { class: "group", role: "group", "aria-label": label },
      ...ids.map((id) => buttons[id].element),
    );
  const measure = group("Measure", "gap", "row", "element", "box", "line");
  const look = group("Look closer", "crosshair", "magnifier", "toggle-guides", "outline", "scan");

  const hint = h("span", { class: "hint" });
  const aboutName = h("b");
  const aboutText = h("span");
  const aboutKey = h("kbd");
  const about = h("span", { class: "about" }, aboutName, " ", aboutText, aboutKey);
  const amount = h("output", { "aria-label": "Magnified" });
  const zoom = h(
    "div",
    { class: "zoom", role: "group", "aria-label": "Magnifier" },
    button("zoom-out", "−", { "aria-label": "Magnify less" }),
    amount,
    button("zoom-in", "+", { "aria-label": "Magnify more" }),
  );
  const element = h(
    "div",
    { class: "bar", role: "toolbar", "aria-label": NAME },
    h("div", { class: "status" }, hint, about, zoom),
    h("div", { class: "tools" }, measure, look, group("Ruler", "pause", "help", "close")),
  );
  return {
    element,
    update(view: BarView) {
      const pressed: Partial<Record<ToolId, boolean>> = {
        gap: view.mode === "gap",
        row: view.mode === "row",
        element: view.mode === "element",
        box: view.mode === "draw" && view.tool === "box",
        line: view.mode === "draw" && view.tool === "line",
        crosshair: view.crosshair,
        magnifier: view.magnifier,
        "toggle-guides": view.guides,
        outline: view.outlined,
        scan: view.scan,
      };
      for (const [id, on] of Object.entries(pressed)) {
        buttons[id as ToolId].element.setAttribute("aria-pressed", String(on));
      }
      buttons.magnifier.element.hidden = !canMagnify;
      measure.hidden = view.paused;
      look.hidden = view.paused;
      zoom.hidden = view.paused || !view.magnifier;
      setText(amount, `${view.zoom}×`);

      // With no tool on, the page already works normally.
      buttons.pause.element.setAttribute("aria-disabled", String(view.mode === "off"));
      setText(buttons.pause.text, view.paused ? "Continue" : "Pause");
      buttons.pause.path.setAttribute("d", view.paused ? CONTINUE_ICON : TOOLS.pause.icon);

      const described = !view.paused && isTool(view.described) ? view.described : null;
      about.hidden = !described;
      hint.hidden = !!described;
      setText(hint, view.hint);
      if (!described) return;
      const { label, about: explanation, key } = TOOLS[described];
      setText(aboutName, label);
      setText(
        aboutText,
        pressed[described] ? `${explanation} Click again to turn it off.` : explanation,
      );
      setText(aboutKey, key);
      aboutKey.hidden = !key;
    },
  };
}

const closeButton = () => h("button", { type: "button", "data-do": "back" }, "Close");

export const helpPanel = (canShowWelcome: boolean) =>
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
    h(
      "div",
      { class: "row" },
      closeButton(),
      h(
        "button",
        { type: "button", "data-do": "welcome", hidden: !canShowWelcome },
        "Show the introduction",
      ),
      h("a", { href: GUIDE_URL, target: "_blank", rel: "noreferrer" }, "Guide with pictures"),
    ),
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
