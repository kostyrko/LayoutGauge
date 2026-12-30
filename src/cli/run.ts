// Runs a saved-check file against one site. The command and the agent server both use it.
import { readFile } from "node:fs/promises";
import type { Browser } from "playwright-core";
import { judgeBoxes, parseChecks, type SavedCheck } from "../core/saved-check.ts";
import { measurePage, openBrowser } from "./browser.ts";
import { Problem } from "./problem.ts";
import type { SignIn } from "./sign-in.ts";

export const DEFAULT_FILE = "layoutgauge.json";
/** Pages open at the same time. A missing element takes seconds, and agents don't wait for minutes. */
const AT_ONCE = 4;

export type State = "pass" | "fail" | "unknown";
export interface CheckResult {
  state: State;
  text: string;
}

export const WORDS: Record<State, string> = {
  pass: "Pass",
  fail: "Fail",
  unknown: "Could not check",
};

export function siteAddress(text: string): URL {
  const url = URL.parse(text);
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new Problem("Give the site's address, such as --url http://localhost:3000");
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Problem(
      `Give the address without a path: ${url.origin}. The paths are in the saved checks.`,
    );
  }
  return url;
}

export async function loadChecks(file: string): Promise<SavedCheck[]> {
  const text = await readFile(file, "utf8").catch(() => {
    throw new Problem(`${file} could not be read. Is the path right?`);
  });
  const parsed = parseChecks(text);
  if (parsed.ok) return parsed.checks;
  const shown = parsed.problems.slice(0, 10);
  const more = parsed.problems.length - shown.length;
  throw new Problem(
    [
      ...shown.map(({ line, message }) => `${file}, line ${line}: ${message}`),
      ...(more ? [`${more} more problems`] : []),
    ].join("\n"),
  );
}

export async function runCheck(
  browser: Browser,
  check: Omit<SavedCheck, "name" | "path">,
  url: URL,
  signIn?: SignIn,
): Promise<CheckResult> {
  try {
    const { a, b } = await measurePage(browser, { ...check, url }, signIn);
    const { pass, text } = judgeBoxes(a.box, b.box, check.measure, check);
    return { state: pass ? "pass" : "fail", text };
  } catch (error) {
    if (error instanceof Problem) return { state: "unknown", text: error.message };
    throw error;
  }
}

/** Where to look, for a check that needs attention. */
const details = ({ path, viewport, a, b, measure }: SavedCheck) =>
  [
    `  A: ${a}`,
    `  B: ${b}`,
    `  Page: ${path}, ${viewport.width} × ${viewport.height}, ${measure}`,
  ].join("\n");

export async function runChecks(
  checks: SavedCheck[],
  site: URL,
  signIn: SignIn | undefined,
  print: (line: string) => void,
): Promise<State> {
  const count: Record<State, number> = { pass: 0, fail: 0, unknown: 0 };
  const browser = await openBrowser();
  try {
    for (let first = 0; first < checks.length; first += AT_ONCE) {
      const group = checks.slice(first, first + AT_ONCE);
      const results = await Promise.all(
        group.map((check) => runCheck(browser, check, new URL(check.path, site), signIn)),
      );
      for (const [index, check] of group.entries()) {
        const { state, text } = results[index] as CheckResult;
        count[state]++;
        print(`${WORDS[state]}: ${check.name}: ${text}`);
        if (state !== "pass") print(details(check));
      }
    }
  } finally {
    await browser.close();
  }
  print(`${count.pass} passed, ${count.fail} failed, ${count.unknown} could not be checked`);
  return count.fail ? "fail" : count.unknown ? "unknown" : "pass";
}
