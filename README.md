# LayoutGauge

Click two elements on any web page, type `16±1`, and see whether the spacing passes. Then copy the result into a ticket or give it to an AI assistant.

LayoutGauge is a Chrome extension, and also an **MCP server** that lets AI assistants such as Claude Code and Codex measure pages themselves.

You point at a gap and set the target once. After that, you, an AI assistant or an automated test can check it again:

- **Exact:** real numbers from the browser, not guesses from a screenshot.
- **Consistent:** the same rules and a clear result every time.
- **Ready to use:** no measuring script to write for each check.

![The target 16±1 is typed and the result is Fail, 3.5 px too large](docs/guide/images/check-a-target.gif)

The extension is for testers, designers and developers, and it needs no AI. Checking through an assistant, the command line or CI is an optional extra. You download the extension from GitHub, because it is not in the Chrome Web Store yet. The extra part is an MCP server and a command, both in one [npm package](https://www.npmjs.com/package/layoutgauge).

- [Website](https://kostyrko.github.io/LayoutGauge/): try the ruler without installing it
- [User guide](docs/guide/README.md)
- [How we measure](docs/how-we-measure.md): read this when a number surprises you
- [Agents and CI](docs/agents-and-ci.md): repeat checks from the command line, or let an AI assistant measure
- [Privacy](PRIVACY.md): nothing leaves your computer
- [Changelog](CHANGELOG.md)

## Connect your AI with the MCP server

MCP is the standard way to give an AI assistant a tool. This line connects Claude Code:

```bash
claude mcp add --scope user layoutgauge -- npx -y layoutgauge mcp
```

The server comes from the [npm package](https://www.npmjs.com/package/layoutgauge), so there is nothing to build. The [install page](https://kostyrko.github.io/LayoutGauge/install.html) has the lines for Codex and Cursor. The same package has a command that runs [saved checks](docs/agents-and-ci.md) without an AI.

### Why give an AI a ruler?

| Without a measuring tool                                                            | With LayoutGauge                                                     |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| An AI often checks a layout from a screenshot, where a few pixels are easy to miss. | It asks one ready tool, through an MCP server.                       |
| To be exact, it has to write a measuring script, often again for the next check.    | It gets the exact gap from the browser.                              |
| Those scripts can differ, so the same gap can be judged in different ways.          | The rules are the same every time, and the same as in the extension. |

A real answer: `Fail: gap is 19.5 px, expected 16±1 px, so it is 3.5 px too large`

## Install

You need Chrome 127 or newer.

1. Download [layoutgauge.zip](https://github.com/kostyrko/LayoutGauge/releases/latest/download/layoutgauge.zip) and unzip it. Keep the folder, because Chrome runs the extension from it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the unzipped folder, the one with `manifest.json` in it.
4. Pin LayoutGauge, open a website and click the icon.

Chrome doesn't update it by itself. For a [new version](https://github.com/kostyrko/LayoutGauge/releases), replace the files in the folder and press the reload arrow on `chrome://extensions`.

### Build it yourself

You need this only to change the code. It takes [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/kostyrko/LayoutGauge.git
cd LayoutGauge
npm install
npm run build
```

Then load the `dist` folder in Chrome, as described above.

After you change the code, run `npm run build` again and press the reload arrow on `chrome://extensions`.

## Develop

| Command                | What it does                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `npm run build`        | Builds the extension into `dist`, and the command and agent server into `dist-cli`       |
| `npm run zip`          | Builds the extension and packs it as `layoutgauge.zip`                                   |
| `npm run package`      | Packs the command and agent server as `layoutgauge-<version>.tgz` for npm                |
| `npm test`             | Runs every check below                                                                   |
| `npm run check`        | Checks types, formatting and lint rules                                                  |
| `npm run test:unit`    | Tests the calculations                                                                   |
| `npm run test:browser` | Tests the built extension in Chromium. Run `npx playwright install chromium` once first. |
| `npm run format`       | Fixes formatting                                                                         |
| `npm run site`         | Builds the website into `_site`                                                          |
| `npm run guide`        | Records the guide's pictures again. Needs [ImageMagick](https://imagemagick.org).        |

### Structure

| Part                  | What it does                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/core/`           | Distances, targets, verdicts and report text. It never touches the page, so it can be reused outside the browser. |
| `src/page/session.ts` | Holds the state, and connects input, measuring and drawing                                                        |
| `src/page/`           | Finding elements, reading styles, drawing, cards and settings                                                     |
| `src/cli/`            | The command and the agent server. They open Chrome and use the same measuring code as the extension.              |
| `src/background.ts`   | Injects the ruler when you click the icon, and takes the picture for the magnifier and the screenshot             |
| `tests/control-page/` | A page whose correct numbers are [worked out by hand](tests/control-page/expected.md)                             |
| `site/`               | The website. `scripts/site.ts` adds the pages from `docs/`, so the guide has one source.                          |
| `docs/decisions/`     | Why things are built this way                                                                                     |

The extension has no runtime libraries. The command uses `playwright-core` to drive Chrome, and the agent server uses the official MCP library.

### Release

1. Set the new version in `package.json`, `package-lock.json` and `public/manifest.json`, and describe it in the [changelog](CHANGELOG.md) under `## <version> (<date>)`.
2. Merge it into the default branch. The [release workflow](.github/workflows/release.yml) runs the tests, then publishes a GitHub release with the changelog text and the ZIP. It does nothing when the version already has a release, and stops when the changelog has no date for it.

The npm package has its own version, description and README in `npm/`, so it can change without a new release of the extension. Set the version in `npm/package.json`, run `npm run package`, then `npm publish layoutgauge-<version>.tgz`.

### Permissions

| Permission  | Why                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| `activeTab` | Reads the current page, only after you open the ruler there. The magnifier uses it to take a picture of the visible part. |
| `scripting` | Adds the ruler to that page                                                                                               |
| `storage`   | Remembers your last target, open sections, guides, zoom and whether to show the introduction                              |

## Licence

[MIT](LICENSE)
