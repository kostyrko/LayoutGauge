import { above, elementAt } from "./elements.ts";

/** The shield would otherwise stop lists and panels inside the page from scrolling. */
export function scrollUnderPointer(event: WheelEvent) {
  if (event.ctrlKey || !event.cancelable) return;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
  const by = { x: event.deltaX * unit, y: event.deltaY * unit };
  let element = elementAt({ x: event.clientX, y: event.clientY });
  for (; element; element = above(element)) {
    if (element === document.scrollingElement || element === document.body) return;
    const { overflowX, overflowY } = getComputedStyle(element);
    const { scrollTop, scrollLeft } = element;
    if (/auto|scroll/.test(overflowY) && by.y) element.scrollTop += by.y;
    if (/auto|scroll/.test(overflowX) && by.x) element.scrollLeft += by.x;
    if (element.scrollTop !== scrollTop || element.scrollLeft !== scrollLeft) {
      event.preventDefault();
      return;
    }
  }
}
