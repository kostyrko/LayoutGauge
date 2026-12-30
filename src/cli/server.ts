// The MCP server for AI agents. Answers hold numbers, selectors and verdicts, never page text.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import {
  DEFAULT_VIEWPORT,
  describeBoxes,
  MEASURES,
  parseChecks,
  type SavedCheck,
} from "../core/saved-check.ts";
import { measurePage, openBrowser } from "./browser.ts";
import { Problem } from "./problem.ts";
import { DEFAULT_FILE, loadChecks, runCheck, runChecks, siteAddress, WORDS } from "./run.ts";
import { loadSignIn } from "./sign-in.ts";

const pageFields = {
  url: z.string().describe("Full address of the page, such as http://localhost:3000/cart"),
  a: z.string().describe('CSS selector that matches one element. " >>> " enters a shadow root.'),
  b: z.string().describe("CSS selector of the other element"),
  viewport: z
    .object({ width: z.int().min(1).max(10_000), height: z.int().min(1).max(10_000) })
    .default(DEFAULT_VIEWPORT)
    .describe("Window size in CSS pixels"),
};

function pageAddress(text: string): URL {
  const url = URL.parse(text);
  if (url && /^(https?|file):$/.test(url.protocol)) return url;
  throw new Problem("url must be a full address, such as http://localhost:3000/cart");
}

const answer = (text: string, isError = false) => ({
  content: [{ type: "text" as const, text }],
  isError,
});

/** A problem goes back to the agent as words. It is never a pass or a fail. */
async function guarded(work: () => Promise<ReturnType<typeof answer>>) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Problem) return answer(`${WORDS.unknown}: ${error.message}`, true);
    console.error(error);
    return answer(`${WORDS.unknown}: LayoutGauge had an unexpected problem`, true);
  }
}

async function withBrowser<T>(work: (browser: Awaited<ReturnType<typeof openBrowser>>) => T) {
  const browser = await openBrowser();
  try {
    return await work(browser);
  } finally {
    await browser.close();
  }
}

export function startServer(version: string, auth: string | undefined) {
  serveStdio(() => {
    const server = new McpServer({ name: "layoutgauge", version });
    const annotations = { readOnlyHint: true, openWorldHint: true };

    server.registerTool(
      "measure",
      {
        description:
          "Measure the spacing and alignment between two elements on a web page, in CSS pixels. Use it instead of judging spacing from a screenshot.",
        inputSchema: z.object(pageFields),
        annotations,
      },
      ({ url, ...request }) =>
        guarded(async () => {
          const address = pageAddress(url);
          const signIn = await loadSignIn(auth);
          const { a, b } = await withBrowser((browser) =>
            measurePage(browser, { ...request, url: address }, signIn),
          );
          return answer(
            [
              `A: ${request.a} (${a.kind})`,
              `B: ${request.b} (${b.kind})`,
              describeBoxes(a.box, b.box),
              `Viewport: ${request.viewport.width} × ${request.viewport.height} CSS px`,
            ].join("\n"),
          );
        }),
    );

    server.registerTool(
      "check",
      {
        description: `Check one distance or alignment between two elements against an expected number of pixels. The answer starts with Pass, Fail or Could not check. The fields a, b, viewport, measure, expected and tolerance are the same as in ${DEFAULT_FILE}, where a check can be saved together with a name and the page's path.`,
        inputSchema: z.object({
          ...pageFields,
          measure: z
            .enum(MEASURES)
            .describe(
              "gap-x is across and gap-y is down. inset-* is the distance from an element to the one around it. align-* is how far B is from A.",
            ),
          expected: z.number().describe("Expected pixels, such as 16"),
          tolerance: z.number().min(0).default(0).describe("Allowed difference in pixels"),
        }),
        annotations,
      },
      ({ url, ...fields }) =>
        guarded(async () => {
          const address = pageAddress(url);
          // The file's own rules, so that a check that works here can also be saved.
          const entry: SavedCheck = { name: "check", path: "/", ...fields };
          const parsed = parseChecks(JSON.stringify({ version: 1, checks: [entry] }));
          if (!parsed.ok) throw new Problem(parsed.problems.map((item) => item.message).join(" "));
          const signIn = await loadSignIn(auth);
          const { state, text } = await withBrowser((browser) =>
            runCheck(browser, entry, address, signIn),
          );
          return answer(`${WORDS[state]}: ${text}`, state === "unknown");
        }),
    );

    server.registerTool(
      "run_saved_checks",
      {
        description: `Run the project's saved spacing checks (${DEFAULT_FILE}) against a site. Use it after changing styles or layout.`,
        inputSchema: z.object({
          url: z.string().describe("The site's address without a path: http://localhost:3000"),
          file: z
            .string()
            .default(DEFAULT_FILE)
            .describe("Path of the saved-check file. Give a full path if it isn't found."),
        }),
        annotations,
      },
      ({ url, file }) =>
        guarded(async () => {
          const site = siteAddress(url);
          const checks = await loadChecks(file);
          const lines: string[] = [];
          const state = await runChecks(checks, site, await loadSignIn(auth), (line) =>
            lines.push(line),
          );
          return answer(lines.join("\n"), state === "unknown");
        }),
    );
    return server;
  });
}
