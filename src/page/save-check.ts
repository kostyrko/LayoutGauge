// A checked gap as an entry for the saved-check file, or as a Playwright test.

import type { Check } from "../core/metrics.ts";
import type { ElementInfo } from "../core/report.ts";
import { FILE_VERSION, parseChecks, type SavedCheck } from "../core/saved-check.ts";
import type { Target } from "../core/target.ts";

export interface Checked {
  a: ElementInfo;
  b: ElementInfo;
  target: Target | null;
  check: Check;
}
type Saved = { ok: true; check: SavedCheck } | { ok: false; message: string };

/** What a copy says about the page. The query and the hash can hold private data. */
export const pagePath = () => location.pathname;
export const leavesOut = () => !!(location.search || location.hash);

export function savedCheck({ a, b, target, check }: Checked): Saved {
  const refuse = (message: string): Saved => ({ ok: false, message });
  if (!target || check.state !== "done") {
    return refuse("Check the gap against a target first.");
  }
  if (!check.metric) return refuse("The elements overlap, so there is no gap to save.");
  if (!/^https?:$/.test(location.protocol)) {
    return refuse("Only a page on a web server can be checked again. This one is a local file.");
  }
  for (const [letter, { matches }] of Object.entries({ A: a, B: b })) {
    if (matches !== 1) {
      return refuse(
        `Can't save this: nothing sets element ${letter} apart, so a later check could find the wrong one.`,
      );
    }
  }
  const { id } = check.metric;
  const kind = id.startsWith("align-") ? "Alignment" : "Gap";
  const saved: SavedCheck = {
    name: `${kind}: ${a.name} and ${b.name}`,
    path: pagePath(),
    viewport: { width: innerWidth, height: innerHeight },
    ...{ a: a.selector, b: b.selector, measure: id },
    ...{ expected: target.expected, tolerance: target.tolerance },
  };
  // The same rules as for the file, so a copy that can't be used is never made.
  const parsed = parseChecks(JSON.stringify({ version: FILE_VERSION, checks: [saved] }));
  if (parsed.ok) return { ok: true, check: saved };
  return refuse(`Can't save this check: ${parsed.problems[0]?.message}`);
}
