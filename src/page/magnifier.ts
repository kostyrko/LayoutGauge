// A round lens over the pointer. It enlarges a picture of the visible page, which Chrome takes
// for the extension. The picture stays in memory and is dropped when the lens is turned off.
import type { Box, Point } from "../core/geometry.ts";
import { h, s } from "./dom.ts";
import { takePicture } from "./picture.ts";

export const ZOOMS = [2, 3, 4, 6, 8];
/** Has to match the size in style.css. */
const LENS = 240;
const SETTLE_TIME = 150;
const PAGE_CHANGE_TIME = 400;

export const lensArea = ({ x, y }: Point): Box => ({
  left: x - LENS / 2,
  top: y - LENS / 2,
  right: x + LENS / 2,
  bottom: y + LENS / 2,
});

/** `onChange` asks for a redraw. `onFail` is called when Chrome refuses to take a picture. */
export function createLens(root: HTMLElement, onChange: () => void, onFail: () => void) {
  const canvas = h("canvas");
  const lines = s("svg");
  const element = h("div", { class: "lens", "aria-hidden": "true" }, canvas, lines);
  element.hidden = true;
  let picture: ImageBitmap | null = null;
  let use: AbortController | null = null;
  let timer = 0;
  let busy = false;
  /** Raised when the page moves, so a picture taken before that is not used. */
  let moves = 0;

  function drop() {
    picture?.close();
    picture = null;
  }

  function schedule(time: number) {
    clearTimeout(timer);
    timer = window.setTimeout(refresh, time);
  }

  async function refresh() {
    const current = use;
    if (!current) return;
    if (busy) {
      schedule(SETTLE_TIME);
      return;
    }
    busy = true;
    let move = moves;
    try {
      const file = await takePicture(() => {
        move = moves;
        if (!current.signal.aborted) root.classList.add("capturing");
        return () => root.classList.remove("capturing");
      });
      const taken = await createImageBitmap(file);
      if (current.signal.aborted || move !== moves) taken.close();
      else {
        drop();
        picture = taken;
      }
    } catch {
      if (!current.signal.aborted) onFail();
    } finally {
      busy = false;
      onChange();
    }
  }

  function moved() {
    moves++;
    drop();
    onChange();
    schedule(SETTLE_TIME);
  }

  return {
    element,
    turnOn() {
      use = new AbortController();
      const options = { capture: true, passive: true, signal: use.signal };
      window.addEventListener("scroll", moved, options);
      window.addEventListener("resize", moved, options);
      const observer = new MutationObserver(() => schedule(PAGE_CHANGE_TIME));
      observer.observe(document.documentElement, {
        ...{ subtree: true, childList: true, attributes: true, characterData: true },
      });
      use.signal.addEventListener("abort", () => observer.disconnect());
      refresh();
    },
    turnOff() {
      use?.abort();
      use = null;
      clearTimeout(timer);
      drop();
      element.hidden = true;
    },
    /** `drawing` holds the lines on the page. The lens draws them again, larger. */
    draw(point: Point | null, zoom: number, drawing: SVGElement[]) {
      element.hidden = !picture || !point;
      if (!picture || !point) return;
      element.style.transform = `translate(${point.x - LENS / 2}px, ${point.y - LENS / 2}px)`;
      const pixels = Math.round(LENS * devicePixelRatio);
      if (canvas.width !== pixels) {
        canvas.width = pixels;
        canvas.height = pixels;
      }
      const context = canvas.getContext("2d");
      if (!context) return;
      const size = LENS / zoom;
      const left = point.x - size / 2;
      const top = point.y - size / 2;
      const scale = picture.width / innerWidth;
      // Outside the window there is no page, so show that instead of an old picture.
      context.fillStyle = "#121a26";
      context.fillRect(0, 0, pixels, pixels);
      // Real pixels, not smoothed ones, because people look for a difference of one pixel.
      context.imageSmoothingEnabled = false;
      context.drawImage(
        picture,
        ...([left * scale, top * scale, size * scale, size * scale] as const),
        ...([0, 0, pixels, pixels] as const),
      );
      lines.setAttribute("viewBox", `${left} ${top} ${size} ${size}`);
      lines.replaceChildren(...drawing.map((shape) => shape.cloneNode(true)));
    },
  };
}
