// The sign-in file: cookies and storage of a browser where the user has signed in.
// Its contents are secret. No message here may quote them.
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import type { BrowserContext, BrowserContextOptions } from "playwright-core";
import { openBrowser } from "./browser.ts";
import { Problem } from "./problem.ts";

export type SignIn = Exclude<BrowserContextOptions["storageState"], string | undefined>;

/** Agent settings files don't expand `~`, so it is done here. */
const fullPath = (file: string) => resolve(file.replace(/^~(?=[/\\])/, homedir()));

export async function loadSignIn(file: string | undefined): Promise<SignIn | undefined> {
  if (file === undefined) return undefined;
  const text = await readFile(fullPath(file), "utf8").catch(() => {
    throw new Problem(
      `The sign-in file ${file} could not be read. Make it with: layoutgauge login`,
    );
  });
  try {
    const state = JSON.parse(text);
    if (Array.isArray(state.cookies) && Array.isArray(state.origins)) return state;
  } catch {
    // The parser's message would quote the file.
  }
  throw new Problem(`${file} is not a sign-in file. Make one with: layoutgauge login`);
}

export async function saveSignIn(context: BrowserContext, file: string) {
  const path = fullPath(file);
  const state = await context.storageState({ indexedDB: true });
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(state), { mode: 0o600 });
  // The mode above applies only to a new file.
  await chmod(path, 0o600);
}

/** Opens a window, waits while the user signs in, and saves the result. */
export async function login(url: URL, file: string) {
  const before = existsSync(fullPath(file)) ? await loadSignIn(file) : undefined;
  const browser = await openBrowser({ headless: false });
  try {
    const context = await browser.newContext({ viewport: null, storageState: before });
    const page = await context.newPage();
    await page.goto(url.href).catch(() => {
      throw new Problem(`The page at ${url.origin} could not be opened`);
    });
    const input = createInterface({ input: process.stdin, output: process.stdout });
    const answered = await Promise.race([
      input.question("Sign in in the window that opened. Then press Enter here. ").then(() => true),
      page.waitForEvent("close", { timeout: 0 }).then(() => false),
      // There is no keyboard, as when an AI assistant starts this command.
      once(input, "close").then(() => false),
    ]);
    input.close();
    if (!answered) {
      throw new Problem(
        "Nothing was saved. Run this in your own terminal, and press Enter there before you close the window.",
      );
    }
    await saveSignIn(context, file);
  } finally {
    await browser.close();
  }
}
