// Pictures of the visible page, which Chrome takes for the extension. The magnifier and the
// screenshot share them, because Chrome allows two a second and each needs its own look.
const PICTURE_INTERVAL = 550;
/** Chrome refuses a picture that comes too soon, and forgets that after a second. */
const RETRY_TIME = 1000;

let last = Number.NEGATIVE_INFINITY;
let queue: Promise<unknown> = Promise.resolve();

const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
const wait = (time: number) => new Promise((done) => setTimeout(done, time));

/** The website runs the ruler without the extension, and only an extension gets the picture. */
export const canTakePictures = () => typeof chrome.runtime?.sendMessage === "function";

async function capture(): Promise<string | null> {
  const url: unknown = await chrome.runtime.sendMessage("capture");
  // Counted from the answer, because a slow computer can delay the request itself.
  last = performance.now();
  return typeof url === "string" ? url : null;
}

/** `prepare` changes what is on screen, and returns how to undo that. */
export function takePicture(prepare: () => () => void): Promise<Blob> {
  const picture = queue.then(async () => {
    await wait(Math.max(0, last + PICTURE_INTERVAL - performance.now()));
    const undo = prepare();
    try {
      // Two frames, so that the change is on the screen before the picture is taken.
      await nextFrame();
      await nextFrame();
      const url = (await capture()) ?? (await wait(RETRY_TIME).then(capture));
      if (!url) throw new Error("Chrome returned no picture");
      // Decoded by hand, because the page's security policy can block data addresses.
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
      return new Blob([bytes], { type: "image/png" });
    } finally {
      undo();
    }
  });
  queue = picture.catch(() => {});
  return picture;
}

/** Such as layoutgauge-2026-12-30-173005.png. It leaves out the site's name on purpose. */
export function pictureName(now: Date) {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join("-");
  return `layoutgauge-${day}-${[now.getHours(), now.getMinutes(), now.getSeconds()].map(two).join("")}.png`;
}

export function savePicture(picture: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(picture);
  link.download = pictureName(new Date());
  // Never added to the page, so the page can't see the click.
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
