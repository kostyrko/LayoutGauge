import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { type BrowserContext, test as base, chromium, expect, type Page } from "@playwright/test";

const EXTENSION = resolve(import.meta.dirname, "../../dist");
const PAGES = resolve(import.meta.dirname, "../control-page");
const TYPES: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript" };

async function startSite() {
  const server = createServer(async (request, response) => {
    const name = new URL(request.url ?? "/", "http://site").pathname.slice(1) || "index.html";
    response.setHeader("Content-Type", TYPES[name.split(".")[1] ?? ""] ?? "text/plain");
    // A strict policy, so every test also proves that the ruler works on careful sites.
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; require-trusted-types-for 'script'",
    );
    try {
      response.end(await readFile(resolve(PAGES, name)));
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return { port: address.port, close: () => server[Symbol.asyncDispose]() };
}

export class Ruler {
  readonly page: Page;
  readonly origin: string;
  private readonly context: BrowserContext;
  constructor(page: Page, origin: string, context: BrowserContext) {
    this.page = page;
    this.origin = origin;
    this.context = context;
  }

  /** A real click on the toolbar icon, which is what grants activeTab. */
  async clickIcon() {
    await this.page.bringToFront();
    const browser = this.context.browser();
    if (!browser) throw new Error("Missing browser");
    const cdp = await browser.newBrowserCDPSession();
    const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{ type: "tab" }] });
    const target = targetInfos.find((item) => item.url === this.page.url());
    if (!target) throw new Error("Missing tab");
    const { extensions } = await cdp.send("Extensions.getExtensions");
    const extension = extensions.find((item) => item.name.startsWith("LayoutGauge"));
    if (!extension) throw new Error("Missing extension");
    await cdp.send("Extensions.triggerAction", { id: extension.id, targetId: target.targetId });
    await cdp.detach();
  }

  get host() {
    return this.page.locator("layoutgauge-ruler");
  }
  get card() {
    return this.page.locator("layoutgauge-ruler .card:visible");
  }
  get heading() {
    return this.card.locator(".big");
  }
  get verdict() {
    return this.page.locator("layoutgauge-ruler .verdict:visible");
  }
  get hint() {
    return this.page.locator("layoutgauge-ruler .hint");
  }
  /** A button in the bar at the bottom. */
  tool(name: string) {
    return this.host.getByRole("toolbar").getByRole("button", { name, exact: true });
  }
  get about() {
    return this.page.locator("layoutgauge-ruler .about");
  }
  get tag() {
    return this.page.locator("layoutgauge-ruler .tag");
  }
  get target() {
    return this.page.locator("layoutgauge-ruler #target");
  }

  async open() {
    await this.clickIcon();
    await expect(this.host).toHaveCount(1);
  }

  async point(selector: string) {
    const box = await this.page.locator(selector).boundingBox();
    if (!box) throw new Error(`No box for ${selector}`);
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  }

  /** Clicks where the element is. Playwright's own click would wait for the element to react. */
  async pick(...selectors: string[]) {
    for (const selector of selectors) {
      await this.point(selector);
      await this.page.mouse.down();
      await this.page.mouse.up();
    }
  }

  press = (...keys: string[]) =>
    keys.reduce((done, key) => done.then(() => this.page.keyboard.press(key)), Promise.resolve());

  async check(text: string) {
    await this.page.keyboard.type(text);
    await this.press("Enter");
  }

  readClipboard = () => this.page.evaluate(() => navigator.clipboard.readText());
}

export const test = base.extend<{ context: BrowserContext; ruler: Ruler }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names from this pattern.
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 1280, height: 800 },
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        // A name that is not localhost makes a plain http page insecure, like a staging site.
        "--host-resolver-rules=MAP staging.test 127.0.0.1",
      ],
    });
    // A click before the worker has started for the first time is lost.
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await expect
      .poll(() => worker.evaluate(() => chrome.action.onClicked.hasListeners()))
      .toBe(true);
    // The introduction has its own test. Here it would open beside every ruler.
    await worker.evaluate(() => chrome.storage.local.set({ welcomeHidden: true }));
    await use(context);
    await context.close();
  },
  ruler: async ({ context }, use) => {
    const site = await startSite();
    const page = context.pages()[0] ?? (await context.newPage());
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    const origin = `http://127.0.0.1:${site.port}`;
    await context.grantPermissions(["clipboard-read"], { origin });
    await page.goto(origin);
    await use(new Ruler(page, origin, context));
    await site.close();
    expect(errors).toEqual([]);
  },
});
export { expect };
