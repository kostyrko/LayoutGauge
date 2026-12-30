// The command, the agent server and the Playwright copy, against pages with known numbers.
// The numbers come from tests/control-page/expected.md.
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { chmod, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { saveSignIn } from "../../src/cli/sign-in.ts";
import { playwrightText } from "../../src/core/playwright-check.ts";
import type { SavedCheck } from "../../src/core/saved-check.ts";
import { expect, test as withRuler } from "./ruler.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const COMMAND = join(ROOT, "dist-cli/layoutgauge.js");
const SECRET = "secret-session-value";

const shell = (body: string, style = "") =>
  `<!doctype html><title>secret title</title><link rel="stylesheet" href="/control.css"><style>${style}</style>${body}`;
const boxes = '<div class="abs" id="gap-a">secret text</div><div class="abs" id="gap-b">B</div>';

/** The control page, plus pages that change, move, fail or need a login. */
async function startSite() {
  const pages: Record<string, string> = {
    "/": shell(boxes),
    "/gap-12": shell(boxes, "#gap-b { left: 192px }"),
    "/gap-20": shell(boxes, "#gap-b { left: 200px }"),
    "/overlap": shell(boxes, "#gap-b { left: 176px }"),
    "/hidden": shell(boxes, "#gap-b { display: none }"),
    "/inside": shell('<div class="abs" id="outer"><div id="inner"></div></div>'),
    // Elements arrive late and then slide into place.
    "/late": shell(
      `<script>setTimeout(() => { document.body.innerHTML = ${JSON.stringify(boxes)}; }, 600)</script>`,
      "@keyframes slide { from { left: 400px } } #gap-b { animation: slide 600ms }",
    ),
    "/restless": shell(
      boxes,
      "@keyframes slide { to { left: 400px } } #gap-b { animation: slide 1s infinite }",
    ),
    "/sign-in": shell("<form>secret form</form>"),
  };
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://site");
    response.setHeader("Content-Type", pathname.endsWith(".css") ? "text/css" : "text/html");
    if (pathname === "/control.css") {
      response.end(await readFile(join(ROOT, "tests/control-page/control.css")));
    } else if (pathname === "/private") {
      if (request.headers.cookie?.includes(SECRET)) response.end(pages["/"]);
      else response.writeHead(302, { Location: "/sign-in?next=secret-query" }).end();
    } else if (pages[pathname]) response.end(pages[pathname]);
    else response.writeHead(404).end("secret error");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => server[Symbol.asyncDispose](),
  };
}

const test = withRuler.extend<{ site: string }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names from this pattern.
  site: async ({}, use) => {
    const { origin, close } = await startSite();
    await use(origin);
    await close();
  },
});

const gap = (path = "/", change: Partial<SavedCheck> = {}): SavedCheck => ({
  name: `Gap on ${path}`,
  path,
  viewport: { width: 1280, height: 800 },
  a: "#gap-a",
  b: "#gap-b",
  measure: "gap-x",
  expected: 16,
  tolerance: 1,
  ...change,
});

function start(file: string, args: string[], cwd = ROOT, env = process.env) {
  return new Promise<{ code: number; output: string }>((done) => {
    execFile(process.execPath, [file, ...args], { cwd, env }, (error, stdout, stderr) => {
      done({ code: error ? Number(error.code) : 0, output: stdout + stderr });
    });
  });
}

/** Writes a saved-check file and runs it. */
async function run(site: string, checks: SavedCheck[], ...args: string[]) {
  const file = test.info().outputPath("layoutgauge.json");
  await writeFile(file, JSON.stringify({ version: 1, checks }));
  const result = await start(COMMAND, ["run", file, "--url", site, ...args]);
  expect(result.output).not.toContain("secret");
  return result;
}

async function connect(...args: string[]) {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [COMMAND, "mcp", ...args] }),
  );
  return {
    client,
    call: async (name: string, input: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: input });
      const [first] = result.content as { text: string }[];
      expect(first?.text).not.toContain("secret");
      return { text: first?.text ?? "", isError: Boolean(result.isError) };
    },
  };
}

test("R20 has its own exit code for pass, fail and could not check", async ({ site }) => {
  const passed = await run(site, [gap()]);
  expect(passed).toMatchObject({
    code: 0,
    output:
      "Pass: Gap on /: gap is 16 px, expected 16±1 px\n1 passed, 0 failed, 0 could not be checked\n",
  });

  const failed = await run(site, [gap(), gap("/gap-12"), gap("/", { a: "#no" })]);
  expect(failed.code).toBe(1);
  expect(failed.output).toContain(
    "Fail: Gap on /gap-12: gap is 12 px, expected 16±1 px, so it is 4 px too small",
  );
  expect(failed.output).toContain("1 passed, 1 failed, 1 could not be checked");

  const overlap = await run(site, [gap("/overlap", { expected: 0, tolerance: 5 })]);
  expect(overlap.code).toBe(1);
});

test("R21 never gives a verdict for a page or element it can't read", async ({ site }) => {
  const { code, output } = await run(site, [
    gap("/", { a: "#no" }),
    gap("/", { a: "div" }),
    gap("/", { a: "##" }),
    gap("/hidden"),
    gap("/restless"),
    gap("/nowhere"),
  ]);
  expect(code).toBe(2);
  expect(output.split("\n").filter((line) => !line.startsWith("  "))).toEqual([
    "Could not check: Gap on /: A was not found: #no",
    "Could not check: Gap on /: A must match one element, but matches 2: div",
    "Could not check: Gap on /: A is not a valid CSS selector: ##",
    "Could not check: Gap on /hidden: B is on the page but not shown: #gap-b",
    "Could not check: Gap on /restless: The elements never stopped moving",
    `Could not check: Gap on /nowhere: /nowhere at ${site} answered with error 404`,
    "0 passed, 0 failed, 6 could not be checked",
    "",
  ]);
});

test("waits for elements that arrive late and move", async ({ site }) => {
  expect(await run(site, [gap("/late")])).toMatchObject({ code: 0 });
});

test("explains a wrong address, file or option", async ({ site }) => {
  expect(await run("http://127.0.0.1:9", [gap()])).toMatchObject({
    code: 2,
    output: expect.stringContaining("could not be opened (ERR_UNSAFE_PORT)"),
  });
  expect(await run(`${site}/cart`, [gap()])).toMatchObject({
    code: 2,
    output: expect.stringContaining(`Give the address without a path: ${site}`),
  });
  expect(await run(site, [gap("/", { path: "cart" })])).toMatchObject({
    code: 2,
    output: expect.stringContaining('line 1: "path" must start with /'),
  });
  expect(await start(COMMAND, ["run", "none.json", "--url", site])).toMatchObject({
    code: 2,
    output: "none.json could not be read. Is the path right?\n",
  });
  expect((await start(COMMAND, ["run", "--ulr", site])).code).toBe(2);
  expect((await start(COMMAND, [])).code).toBe(2);
  expect((await start(COMMAND, ["--help"])).code).toBe(0);
});

test("R19 and R25 give the same number by hand, by command and to an agent", async ({ ruler }) => {
  const { origin } = ruler;
  const { call, client } = await connect();
  const pairs = [
    { a: "#gap-a", b: "#gap-b", number: "16", expected: 16, tolerance: 0 },
    { a: "#fraction-a", b: "#fraction-b", number: "15.89", expected: 16, tolerance: 0.1 },
    { a: "x-card >>> .one", b: "x-card >>> .two", number: "24", expected: 20, tolerance: 1 },
  ];
  await ruler.open();
  for (const { number, ...pair } of pairs) {
    await ruler.pick(pair.a.replace(" >>> ", " "), pair.b.replace(" >>> ", " "));
    await expect(ruler.heading).toHaveText(`${number} px across`);
    const verdict = pair.expected === 20 ? "Fail" : "Pass";
    await ruler.check(`${pair.expected}±${pair.tolerance}`);
    await expect(ruler.verdict).toContainText(verdict);
    await ruler.press("n");

    const line = `${verdict}: `;
    const command = await run(origin, [gap("/", pair)]);
    expect(command.output).toContain(`${line}Gap on /: gap is ${number} px`);
    const checked = await call("check", { url: origin, measure: "gap-x", ...pair });
    expect(checked.text).toContain(`${line}gap is ${number} px`);
    const measured = await call("measure", { url: origin, a: pair.a, b: pair.b });
    expect(measured.text).toContain(`gap-x: ${number} px (horizontal, right edge of A`);
  }
  await client.close();
});

test("R25 gives agents three actions, and says what is wrong", async ({ site }) => {
  const { call, client } = await connect();
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).toEqual(["measure", "check", "run_saved_checks"]);

  const file = test.info().outputPath("layoutgauge.json");
  await writeFile(file, JSON.stringify({ version: 1, checks: [gap(), gap("/gap-12")] }));
  const ran = await call("run_saved_checks", { url: site, file });
  expect(ran.isError).toBe(false);
  expect(ran.text).toContain("gap is 12 px, expected 16±1 px, so it is 4 px too small");
  expect(ran.text).toContain("1 passed, 1 failed, 0 could not be checked");

  const pair = { url: `${site}/`, a: "#gap-a", b: "#gap-b" };
  for (const [name, input, reason] of [
    ["measure", { ...pair, a: "#no" }, "A was not found: #no"],
    ["measure", { ...pair, url: "cart" }, "url must be a full address"],
    ["check", { ...pair, measure: "gap-x", expected: -1 }, "can't be below 0"],
    ["run_saved_checks", { url: site, file: "none.json" }, "could not be read"],
  ] as const) {
    expect(await call(name, input)).toEqual({
      isError: true,
      text: expect.stringMatching(new RegExp(`^Could not check: .*${reason}`)),
    });
  }
  await client.close();
});

test("checks a page behind a login without showing the sign-in", async ({ site, browser }) => {
  const auth = test.info().outputPath("deep/auth.json");
  await mkdir(dirname(auth), { recursive: true });
  await writeFile(auth, "{}");
  await chmod(auth, 0o644);
  const context = await browser.newContext();
  await context.addCookies([{ name: "session", value: SECRET, url: site }]);
  await saveSignIn(context, auth);
  await context.close();
  if (process.platform !== "win32") expect((await stat(auth)).mode & 0o777).toBe(0o600);

  const without = await run(site, [gap("/private")]);
  expect(without.code).toBe(2);
  expect(without.output).toContain(
    "The site opened /sign-in instead of /private. If it needs a login, use --auth",
  );
  expect(await run(site, [gap("/private")], "--auth", auth)).toMatchObject({ code: 0 });

  const { call, client } = await connect("--auth", auth);
  const input = { url: `${site}/private`, a: "#gap-a", b: "#gap-b" };
  expect((await call("measure", input)).text).toContain("gap-x: 16 px");
  await client.close();

  for (const broken of [`${SECRET}`, `{"cookies":[{"name":"${SECRET}"}],"origins":[]}`]) {
    await writeFile(auth, broken);
    const result = await run(site, [gap("/private")], "--auth", auth);
    expect(result.code).toBe(2);
    expect(result.output).toContain("layoutgauge login");
  }
});

test("stops the agent server when the agent goes away", async () => {
  const server = spawn(process.execPath, [COMMAND, "mcp"], {
    stdio: ["pipe", "ignore", "inherit"],
  });
  server.stdin.end();
  const [code] = await once(server, "exit");
  expect(code).toBe(0);
});

test("R23 copies a test that runs unchanged in a Playwright project", async ({ site }) => {
  test.setTimeout(60_000);
  const inside = { a: "#outer", b: "#inner" };
  const cases: [string, SavedCheck, boolean][] = [
    ["gap", gap(), true],
    ["gap-20", gap("/gap-20"), false],
    ["overlap", gap("/overlap", { expected: 0, tolerance: 5 }), false],
    ["late", gap("/late", { name: 'A "quoted" name' }), true],
    ["inset", gap("/inside", { ...inside, measure: "inset-top", expected: 12 }), true],
    ["inset-wrong", gap("/inside", { ...inside, measure: "inset-right", expected: 80 }), false],
    ["align", gap("/", { measure: "align-top", expected: 0, tolerance: 0 }), true],
    ["center", gap("/", { measure: "align-center", expected: 95, tolerance: 0 }), false],
  ];
  const folder = test.info().outputPath("project");
  await mkdir(folder, { recursive: true });
  // Without its own package.json, the project would empty this repository's test-results.
  await writeFile(join(folder, "package.json"), "{}");
  await writeFile(
    join(folder, "playwright.config.ts"),
    `export default { workers: 4, reporter: "json", use: { baseURL: ${JSON.stringify(site)} } };`,
  );
  for (const [name, check] of cases) {
    await writeFile(join(folder, `${name}.spec.ts`), playwrightText(check));
  }
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(PW|PLAYWRIGHT|TEST_)/.test(name)),
  );
  const cli = join(ROOT, "node_modules/@playwright/test/cli.js");
  const { output } = await start(cli, ["test"], folder, env);
  const report = JSON.parse(output) as {
    suites: { file: string; specs: { ok: boolean }[] }[];
  };
  const results = report.suites.map(({ file, specs }) => [file, specs.map(({ ok }) => ok)]);
  expect(Object.fromEntries(results)).toEqual(
    Object.fromEntries(cases.map(([name, , pass]) => [`${name}.spec.ts`, [pass]])),
  );
});
