import { NAME } from "./name.ts";

export const PDF_HINT = "Can't measure here: this is a PDF, not a web page.";
export const FRAME_HINT = `Can't measure here: this is an embedded frame, and ${NAME} reads the main page only.`;

export interface HintState {
  mode: "gap" | "row" | "element" | "draw" | "off";
  tool: "box" | "line";
  paused: boolean;
  /** Why the element under the pointer can't be measured. Empty when it can. */
  blocked: string;
  /** How many elements are pinned. */
  pinned: 0 | 1 | 2;
  lost: boolean;
  /** The letter being picked again. */
  replacing: "A" | "B" | null;
  view: "distance" | "align";
  needsChoice: boolean;
  offeredTarget: string;
  checked: boolean;
  drawn: boolean;
  crosshair: boolean;
  magnifier: boolean;
  scan: boolean;
}

/** One hint at a time: the next useful step. */
export function hintFor(state: HintState): string {
  if (state.paused) return "Paused, so the page works normally. Press P to continue.";
  if (state.mode === "off") {
    if (state.scan) return "Choose a finding in the list to see it on the page.";
    if (state.magnifier)
      return "Move the pointer to magnify the page. Press + or − to change how much.";
    if (state.crosshair) return "Move the pointer to see what lines up across and down.";
    return "Nothing is measuring, so the page works normally. Choose a tool to start.";
  }
  if (state.blocked) return state.blocked;
  if (state.mode === "draw") {
    if (state.drawn) return "Press C to copy the size, or drag again. Arrow keys adjust the end.";
    return state.tool === "box"
      ? "Drag to draw a box."
      : "Drag to draw a line. Hold Shift to keep it straight.";
  }
  if (state.replacing) {
    return `Click the new element ${state.replacing}, or press Esc to keep the old one.`;
  }
  if (state.mode === "row") {
    if (!state.pinned) return "Click any item of a row, list or grid.";
    if (state.lost) return "Click an item to replace the missing one, or press Esc.";
    if (state.checked) return "Press C to copy the result, or N for a new row.";
    return state.offeredTarget
      ? `Press Enter to check every gap against ${state.offeredTarget}, or type another target.`
      : "Type a target for every gap. Press ↑ or ↓ for a larger or smaller row.";
  }
  if (state.lost) return "Click an element to replace the missing one, or press Esc.";
  if (state.mode === "element") {
    return state.pinned
      ? "Hold Alt and point at another element for a quick distance."
      : "Click an element to see its details.";
  }
  if (state.pinned === 0) return "Click the first element.";
  if (state.pinned === 1) return "Click the second element. Press ↑ if you need a wider first one.";
  if (state.checked) return "Press C to copy the result, or N for a new gap.";
  if (state.needsChoice) {
    return state.view === "align"
      ? "Choose which edges should line up."
      : "Choose which distance to check.";
  }
  return state.offeredTarget
    ? `Press Enter to check against ${state.offeredTarget}, or type another target.`
    : "Type a target such as 16±1, then press Enter.";
}
