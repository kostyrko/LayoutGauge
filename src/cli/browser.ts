// Opens pages in the Chrome that is already on the computer, and reads boxes from them.
import { readFileSync } from "node:fs";
import { type Browser, chromium, type LaunchOptions, type Page } from "playwright-core";
import type { Box } from "../core/geometry.ts";
import type { Viewport } from "../core/report.ts";
import type { Found, Reading } from "../page/read.ts";
import { Problem } from "./problem.ts";
import type { SignIn } from "./sign-in.ts";

const LOAD_TIME = 30_000;
const FIND_TIME = 5000;
const PAUSE = 100;
/** How many equal readings in a row mean that the page has stopped moving. */
const STEADY = 3;

export async function openBrowser(options: LaunchOptions = {}): Promise<Browser> {
  let failure = "";
  // Chrome first, then a browser that Playwright has downloaded, then Edge.
  for (const channel of ["chrome", undefined, "msedge"]) {
    try {
      return await chromium.launch({ ...options, channel });
    } catch (error) {
      const [reason = ""] = String(error).split("\n");
      if (!/is not found|doesn't exist/.test(reason)) failure ||= reason;
    }
  }
  throw new Problem(
    failure
      ? `Chrome could not start. ${failure}`
      : "Google Chrome wasn't found. Install it from https://www.google.com/chrome/ and try again.",
  );
}

export interface PageRequest {
  url: URL;
  viewport: Viewport;
  a: string;
  b: string;
}
export interface Measured {
  box: Box;
  /** Which box was measured, such as "border box". */
  kind: string;
}

const source = () => readFileSync(new URL("./page.js", import.meta.url), "utf8");

/** Opens a page and waits until both elements are there and have stopped moving. */
export async function measurePage(
  browser: Browser,
  { url, viewport, a, b }: PageRequest,
  signIn?: SignIn,
): Promise<{ a: Measured; b: Measured }> {
  const context = await browser.newContext({ viewport, storageState: signIn }).catch(() => {
    // Playwright's own message could quote the file.
    throw new Problem("The sign-in file can't be used. Make a new one with: layoutgauge login");
  });
  try {
    const page = await context.newPage();
    await load(page, url);
    const reading = await settle(page, a, b);
    const problems = [describe("A", a, reading.a), describe("B", b, reading.b)].filter(Boolean);
    if (reading.a.state === "found" && reading.b.state === "found") {
      return { a: reading.a, b: reading.b };
    }
    throw new Problem([...problems, movedTo(page, url)].filter(Boolean).join(". "));
  } finally {
    await context.close();
  }
}

async function load(page: Page, url: URL) {
  // Only the origin is shown, because a full address can hold private data.
  const site = url.protocol === "file:" ? "this file" : url.origin;
  const response = await page.goto(url.href, { timeout: LOAD_TIME }).catch((error) => {
    const code = /net::(\w+)/.exec(String(error))?.[1];
    if (code === "ERR_CONNECTION_REFUSED") {
      throw new Problem(`Nothing answers at ${site}. Is the site running?`);
    }
    if (code === "ERR_HTTP_RESPONSE_CODE_FAILURE") {
      throw new Problem(`${url.pathname} at ${site} answered with an error`);
    }
    if (code) throw new Problem(`The page at ${site} could not be opened (${code})`);
    throw new Problem(`The page at ${site} did not load in ${LOAD_TIME / 1000} seconds`);
  });
  if (response && response.status() >= 400) {
    throw new Problem(`${url.pathname} at ${site} answered with error ${response.status()}`);
  }
}

async function settle(page: Page, a: string, b: string): Promise<Reading> {
  const call = `(() => { ${source()}; return layoutgaugePage.read(${JSON.stringify(a)}, ${JSON.stringify(b)}); })()`;
  const end = Date.now() + FIND_TIME;
  let last: Reading | null = null;
  let steady = 0;
  while (Date.now() < end) {
    // Reading fails while the page goes to another address. The next try reads the new page.
    const reading = await page.evaluate<Reading>(call).catch(() => null);
    steady = reading && JSON.stringify(reading) === JSON.stringify(last) ? steady + 1 : 1;
    last = reading;
    const complete = reading?.ready && reading.a.state === "found" && reading.b.state === "found";
    if (complete && steady >= STEADY) return reading;
    // Waiting can't repair a selector.
    if (reading?.a.state === "invalid" || reading?.b.state === "invalid") return reading;
    await page.waitForTimeout(PAUSE);
  }
  if (!last) throw new Problem("The page kept reloading, so nothing could be measured");
  if (last.a.state === "found" && last.b.state === "found") {
    throw new Problem(
      last.ready ? "The elements never stopped moving" : "The page's fonts did not finish loading",
    );
  }
  return last;
}

function describe(letter: string, selector: string, found: Found): string {
  switch (found.state) {
    case "found":
      return "";
    case "missing":
      return `${letter} was not found: ${selector}`;
    case "hidden":
      return `${letter} is on the page but not shown: ${selector}`;
    case "invalid":
      return `${letter} is not a valid CSS selector: ${selector}`;
    case "many":
      return `${letter} must match one element, but matches ${found.count}: ${selector}`;
  }
}

/** A login page is the usual reason for missing elements. */
function movedTo(page: Page, asked: URL): string {
  const now = new URL(page.url());
  const plain = (url: URL) => url.pathname.replace(/\/$/, "");
  if (now.origin === asked.origin && plain(now) === plain(asked)) return "";
  const place = now.origin === asked.origin ? now.pathname : now.host;
  return `The site opened ${place} instead of ${asked.pathname}. If it needs a login, use --auth`;
}
