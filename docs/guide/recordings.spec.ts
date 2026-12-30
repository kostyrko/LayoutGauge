// Records the pictures for the guide from the real extension: `npm run guide`.
// It needs ImageMagick. Each step is one screenshot with a drawn pointer.
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Ruler, test } from "../../tests/browser/ruler.ts";

const IMAGES = resolve(import.meta.dirname, "images");
const POINTER = "M0,0 L0,17 L4,13 L7,20 L10,19 L7,12 L12,12 Z";

/** Wide enough for the whole bar on one line. The website shows it at 760 × 520, the same shape. */
const SIZE = { width: 912, height: 624 };
test.use({ viewport: SIZE });

class Recorder {
  private readonly frames: string[] = [];
  private pointer = { x: 600, y: 60 };
  private readonly ruler: Ruler;
  private readonly folder: string;
  constructor(ruler: Ruler, folder: string) {
    this.ruler = ruler;
    this.folder = folder;
  }

  async frame(seconds: number) {
    await this.ruler.page.waitForTimeout(120);
    const file = join(this.folder, `${this.frames.length}.png`);
    await this.ruler.page.screenshot({ path: file });
    const { x, y } = this.pointer;
    execFileSync("magick", [
      ...[file, "-fill", "black", "-stroke", "white", "-draw"],
      ...[`translate ${x},${y} path '${POINTER}'`, file],
    ]);
    this.frames.push("-delay", String(Math.round(seconds * 100)), file);
  }

  async point(selector: string) {
    const box = await this.ruler.page.locator(selector).boundingBox();
    if (!box) throw new Error(`No box for ${selector}`);
    await this.pointAt(box.x + box.width / 2, box.y + box.height / 2);
  }

  async pointAt(x: number, y: number) {
    this.pointer = { x: Math.round(x), y: Math.round(y) };
    await this.ruler.page.mouse.move(x, y);
  }

  async click() {
    await this.ruler.page.mouse.down();
    await this.ruler.page.mouse.up();
  }

  /** The website shows the last frame as a still picture to people who asked for less motion. */
  save(name: string) {
    execFileSync("magick", [this.frames.at(-1) ?? "", join(IMAGES, `${name}.png`)]);
    execFileSync("magick", [
      ...["-loop", "0", ...this.frames, "-layers", "Optimize", join(IMAGES, `${name}.gif`)],
    ]);
  }
}

async function record(
  ruler: Ruler,
  name: string,
  steps: (recorder: Recorder) => Promise<void>,
  demo = "demo.html",
) {
  const folder = await mkdtemp(join(tmpdir(), "guide-"));
  const html = await readFile(resolve(import.meta.dirname, demo), "utf8");
  await ruler.page.setViewportSize(SIZE);
  await ruler.page.route("**/guide", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await ruler.page.goto(`${ruler.origin}/guide`);
  const recorder = new Recorder(ruler, folder);
  await ruler.page.mouse.move(600, 60);
  await ruler.open();
  await steps(recorder);
  recorder.save(name);
  await rm(folder, { recursive: true });
}

const BACK = '[data-testid="back"]';
const NEXT = '[data-testid="next"]';

async function measure(recorder: Recorder, seconds: number) {
  await recorder.point(BACK);
  await recorder.frame(seconds);
  await recorder.click();
  await recorder.point(NEXT);
  await recorder.frame(seconds);
  await recorder.click();
}

test("measure a gap", ({ ruler }) =>
  record(ruler, "measure-a-gap", async (recorder) => {
    await recorder.frame(1.2);
    await measure(recorder, 1.4);
    await recorder.frame(3.5);
  }));

test("check a target", ({ ruler }) =>
  record(ruler, "check-a-target", async (recorder) => {
    await measure(recorder, 0.8);
    await recorder.frame(1.2);
    for (const letter of "16±1") {
      await ruler.page.keyboard.type(letter);
      await recorder.frame(0.3);
    }
    await ruler.press("Enter");
    await recorder.frame(3.5);
  }));

test("copy a result", ({ ruler }) =>
  record(ruler, "copy-a-result", async (recorder) => {
    await measure(recorder, 0.6);
    await ruler.check("16±1");
    await recorder.frame(1.5);
    await recorder.point("layoutgauge-ruler [data-do='copy-ai']:visible");
    await recorder.frame(0.8);
    await recorder.click();
    await recorder.frame(3);
  }));

test("see margins and padding", ({ ruler }) =>
  record(ruler, "margins-and-padding", async (recorder) => {
    await ruler.press("e");
    await recorder.frame(1);
    await recorder.pointAt(440, 100);
    await recorder.frame(1.2);
    await recorder.click();
    await recorder.frame(1.5);
    await ruler.press("s");
    await recorder.frame(3.5);
  }));

test("check a row", ({ ruler }) =>
  record(
    ruler,
    "check-a-row",
    async (recorder) => {
      await recorder.point("layoutgauge-ruler .tool[data-do='row']");
      await recorder.frame(1.5);
      await recorder.click();
      await recorder.point('[data-testid="solo"]');
      await recorder.frame(1.4);
      await recorder.click();
      await recorder.frame(1.5);
      await ruler.page.keyboard.type("16");
      await recorder.frame(0.6);
      await ruler.press("Enter");
      await recorder.frame(3.5);
    },
    "demo-row.html",
  ));

test("scan a page", ({ ruler }) =>
  record(
    ruler,
    "scan-a-page",
    async (recorder) => {
      await recorder.point("layoutgauge-ruler .tool[data-do='scan']");
      await recorder.frame(1.5);
      await recorder.click();
      await recorder.frame(1.8);
      await recorder.point("layoutgauge-ruler [data-scan='select']");
      await recorder.click();
      await recorder.frame(3.5);
    },
    "demo-row.html",
  ));

test("look closer", ({ ruler }) =>
  record(ruler, "look-closer", async (recorder) => {
    await ruler.press("g");
    await recorder.point("layoutgauge-ruler .tool[data-do='crosshair']");
    await recorder.frame(1.5);
    await recorder.click();
    for (const [x, y] of [
      [120, 100],
      [184, 142],
    ] as const) {
      await recorder.pointAt(x, y);
      await recorder.frame(1.2);
    }
    await ruler.press("z");
    await ruler.host.locator(".lens").waitFor();
    await recorder.frame(1.8);
    await recorder.pointAt(204, 160);
    await recorder.frame(3);
  }));
