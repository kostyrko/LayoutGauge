// Prints the text of the GitHub release: how to install it, and this version's part of the changelog.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFile(resolve(root, path), "utf8");

const { version } = JSON.parse(await read("package.json")) as { version: string };
const sections = (await read("CHANGELOG.md")).split(/^## /m);
const section = sections.find(
  (text) => /^\S+ \(\d{4}-\d{2}-\d{2}\)/.test(text) && text.startsWith(`${version} `),
);
if (!section) throw new Error(`CHANGELOG.md has no part with a date for version ${version}`);

console.log(`${section.slice(section.indexOf("\n")).trim()}

## Install

You need Chrome 127 or newer. LayoutGauge isn't in the Chrome Web Store yet, so you add it yourself:

1. Download \`layoutgauge.zip\` below and unzip it. Keep the folder, because Chrome runs the extension from it.
2. Open \`chrome://extensions\` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the unzipped folder, the one with \`manifest.json\` in it.
4. Pin LayoutGauge, open a website and click the icon.

It runs only on the page where you open it, and [sends nothing anywhere](https://kostyrko.github.io/LayoutGauge/privacy.html). The [guide](https://kostyrko.github.io/LayoutGauge/guide.html) shows how to use it.`);
