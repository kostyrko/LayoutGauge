// The one list of keys. Both the keyboard handler and the help screen use it.
export type ActionId =
  | "gap"
  | "row"
  | "element"
  | "box"
  | "line"
  | "parent"
  | "child"
  | "previous"
  | "next"
  | "confirm"
  | "back"
  | "new"
  | "target"
  | "choice"
  | "align"
  | "copy"
  | "copy-ai"
  | "screenshot"
  | "copy-check"
  | "copy-playwright"
  | "spacing"
  | "layout"
  | "columns"
  | "baseline"
  | "guides"
  | "outline"
  | "scan"
  | "crosshair"
  | "magnifier"
  | "zoom-in"
  | "zoom-out"
  | "pause"
  | "bar"
  | "help";

export interface KeyEntry {
  /** As KeyboardEvent.key, with "Shift+" in front where needed. Empty for held keys. */
  key: string;
  action: ActionId | null;
  shown: string;
  text: string;
}

const entry = (
  key: string,
  action: ActionId,
  text: string,
  shown = key.toUpperCase(),
): KeyEntry => ({
  key,
  action,
  shown,
  text,
});
const held = (shown: string, text: string): KeyEntry => ({ key: "", action: null, shown, text });

export const KEY_GROUPS: { title: string; keys: KeyEntry[] }[] = [
  {
    title: "Measure (press again to turn off)",
    keys: [
      entry("g", "gap", "Gap: the distance between two elements"),
      entry("r", "row", "Row: every gap in a row, list or grid"),
      entry("e", "element", "Element: size, position and spacing of one element"),
      entry("d", "box", "Box: drag to draw one and see its size"),
      entry("i", "line", "Line: drag between any two points"),
    ],
  },
  {
    title: "Select",
    keys: [
      entry("Enter", "confirm", "Select the outlined element, or run the check", "Enter"),
      entry("ArrowUp", "parent", "Go to the parent", "↑"),
      entry("ArrowDown", "child", "Go to the first child", "↓"),
      entry("ArrowLeft", "previous", "Go to the previous sibling", "←"),
      entry("ArrowRight", "next", "Go to the next sibling", "→"),
      held("Alt", "Hold and point for a quick distance from the selected element"),
      held("Shift", "Hold while drawing a line to keep it straight"),
      entry("n", "new", "Start a new measurement"),
      entry("Escape", "back", "Go back one step, then close", "Esc"),
    ],
  },
  {
    title: "Check and copy",
    keys: [
      entry("t", "target", "Type a target. Typing a number works too"),
      entry("m", "choice", "Choose the next distance, edge or direction"),
      entry("a", "align", "Switch between distance and alignment"),
      entry("c", "copy", "Copy the result for a ticket"),
      entry("Shift+c", "copy-ai", "Copy for AI, with selectors", "Shift C"),
      entry("Shift+k", "copy-check", "Copy as a saved check, to run it again later", "Shift K"),
      entry("Shift+p", "copy-playwright", "Copy as a Playwright test", "Shift P"),
      entry("Shift+s", "screenshot", "Save a screenshot with the lines and the result", "Shift S"),
    ],
  },
  {
    title: "Look closer",
    keys: [
      entry("x", "crosshair", "Crosshair: lines across and down the whole window"),
      entry("z", "magnifier", "Magnifier: enlarge the page around the pointer"),
      entry("+", "zoom-in", "Magnify more"),
      entry("-", "zoom-out", "Magnify less", "−"),
    ],
  },
  {
    title: "Layout",
    keys: [
      entry("s", "spacing", "Margins, padding and content size of an element"),
      entry("f", "layout", "Flex and grid details of an element"),
      entry("l", "columns", "Column guides"),
      entry("b", "baseline", "Baseline guides"),
      entry("Shift+l", "guides", "Guide settings", "Shift L"),
      entry("o", "outline", "Outline every element by type"),
      entry("w", "scan", "Scan the whole page for spacing off your scale"),
    ],
  },
  {
    title: "Ruler",
    keys: [
      entry("p", "pause", "Pause, so you can use the page"),
      entry("h", "bar", "Hide or show the bar and the cards, to reach what is under them"),
      entry("?", "help", "This help"),
    ],
  },
];

const ENTRIES = KEY_GROUPS.flatMap((group) => group.keys);

export const shownKey = (action: ActionId) =>
  ENTRIES.find((item) => item.action === action)?.shown ?? "";

export function actionFor(event: KeyboardEvent): ActionId | null {
  if (event.key === "?") return "help";
  if (event.key === "+" || event.key === "=") return "zoom-in";
  if (event.key === "-") return "zoom-out";
  let key = event.key;
  if (key.length === 1) {
    // On a Cyrillic or Greek layout, use the letter printed at that position.
    const latin = /^[a-z]$/i.test(key) ? key : /^Key([A-Z])$/.exec(event.code)?.[1];
    if (!latin) return null;
    key = `${event.shiftKey ? "Shift+" : ""}${latin.toLowerCase()}`;
  }
  return ENTRIES.find((item) => item.key === key)?.action ?? null;
}
