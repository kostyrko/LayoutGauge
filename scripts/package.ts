// Collects what goes to npm in npm-package: the command, its own README and the licence.
// The repository's package.json stays private, so the repository can't be published by mistake.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "npm-package");

const {
  private: _private,
  scripts: _scripts,
  devDependencies: _devDependencies,
  ...published
} = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
// npm has its own version, because a new one in the repository's package.json releases the extension.
const own = JSON.parse(await readFile(join(root, "npm/package.json"), "utf8"));

await rm(out, { recursive: true, force: true });
await mkdir(out);
await writeFile(
  join(out, "package.json"),
  `${JSON.stringify({ ...published, ...own }, null, 2)}\n`,
);
for (const [from, to] of [
  ["dist-cli", "dist-cli"],
  ["npm/README.md", "README.md"],
  ["LICENSE", "LICENSE"],
] as const) {
  await cp(join(root, from), join(out, to), { recursive: true });
}
