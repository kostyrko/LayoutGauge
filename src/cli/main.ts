#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Problem } from "./problem.ts";
import { DEFAULT_FILE, loadChecks, runChecks, type State, siteAddress } from "./run.ts";
import { loadSignIn, login } from "./sign-in.ts";

const HELP = `Check spacing on web pages.

  layoutgauge run --url <address> [file]     Run saved checks. The file is ${DEFAULT_FILE} unless given.
  layoutgauge mcp                            Start the server for AI agents.
  layoutgauge login <address> --auth <file>  Sign in once, and save it for pages behind a login.

  --auth <file>  Use a saved sign-in, with run or mcp. Keep this file out of your repository.
  --help         Show this text.
  --version      Show the version.

Exit codes of run: 0 all passed, 1 something failed, 2 something could not be checked.`;

const EXIT: Record<State, number> = { pass: 0, fail: 1, unknown: 2 };

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        url: { type: "string" },
        auth: { type: "string" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
      },
    });
  } catch (error) {
    throw new Problem(`${(error as Error).message}\n\n${HELP}`);
  }
}

async function main(): Promise<number> {
  const { values, positionals } = readArguments();
  const [command, subject, ...rest] = positionals;
  if (values.version || values.help) {
    console.log(values.version ? version : HELP);
    return 0;
  }
  if (rest.length) throw new Problem(`Too many arguments: ${rest.join(" ")}\n\n${HELP}`);

  switch (command) {
    case "run": {
      const site = siteAddress(values.url ?? "");
      const checks = await loadChecks(subject ?? DEFAULT_FILE);
      return EXIT[await runChecks(checks, site, await loadSignIn(values.auth), console.log)];
    }
    case "login": {
      const url = URL.parse(subject ?? "");
      if (!url || !/^https?:$/.test(url.protocol) || !values.auth) {
        throw new Problem(
          "Give an address and a file, such as: layoutgauge login https://staging.example.com --auth ~/.layoutgauge/staging.json",
        );
      }
      await login(url, values.auth);
      console.log(
        `Saved to ${values.auth}. It works like a password, so don't share or commit it.`,
      );
      return 0;
    }
    case "mcp": {
      const { startServer } = await import("./server.ts");
      startServer(version, values.auth);
      return 0;
    }
    default:
      throw new Problem(HELP);
  }
}

try {
  // Not process.exit, which would stop the agent server and cut off long output.
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Problem ? error.message : error);
  process.exitCode = EXIT.unknown;
}
