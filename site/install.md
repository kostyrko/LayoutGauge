# Install LayoutGauge

{{#soon}}
**LayoutGauge isn't in the Chrome Web Store or on npm yet.** For now you download the extension from GitHub and add it to Chrome yourself, as described here.
{{/soon}}

There are two steps. The first gives you the whole ruler. The second is optional, and only for people who want an AI assistant or CI to measure too.

You can do both by hand, or give this line to an AI assistant that can run commands on your computer:

```text
Read {{page}} and set up LayoutGauge for me.
```

## 1. Add it to Chrome

{{#released}}

1. Open [LayoutGauge in the Chrome Web Store]({{store}}) and choose **Add to Chrome**.
2. Pin LayoutGauge, open a website and click the icon.
   {{/released}}
   {{#soon}}
   You need Chrome 127 or newer.

1. Download [layoutgauge.zip]({{zip}}) and unzip it. Keep the folder, because Chrome runs the extension from it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the unzipped folder, the one with `manifest.json` in it.
4. Pin LayoutGauge, open a website and click the icon.

Chrome doesn't update it by itself. For a [new version]({{repo}}/releases), replace the files in the folder and press the reload arrow on `chrome://extensions`.
   {{/soon}}

That's all you need to measure, check and copy results. The extension runs only on the page where you open it, and [sends nothing anywhere](../PRIVACY.md). The [guide](../docs/guide/README.md) shows how to use it.

## 2. Connect an AI assistant (optional)

Your assistant can then check spacing itself:

- **Exact:** real numbers from the browser, not guesses from a screenshot.
- **Consistent:** the same rules as in the extension, and a clear result every time.
- **Ready to use:** no measuring script to write for each check.

It opens its own Chrome window in the background, so it can't see your tabs.

{{#released}}
You need [Node.js](https://nodejs.org) 22 or newer and Google Chrome. Nothing else has to be installed first.
{{/released}}
{{#soon}}
This part isn't in the ZIP, so you build it yourself. You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 26 or newer and Google Chrome.

```bash
git clone {{repo}}.git
cd LayoutGauge
npm install
npm run build
```

Then run the line for your assistant in the same `LayoutGauge` folder. Keep the folder, because the assistant starts the server from it.
{{/soon}}

**Claude Code**

```bash
claude mcp add --scope user layoutgauge -- {{command}} mcp
```

**Codex**

```bash
codex mcp add layoutgauge -- {{command}} mcp
```

**Cursor:** add this to `~/.cursor/mcp.json`.{{#soon}} Replace `/full/path/to` with the place of your folder.{{/soon}}

```json
{
  "mcpServers": {
    "layoutgauge": {{config}}
  }
}
```

Start a new session in your assistant, and ask: _"Measure the gap between the Back and Invite buttons on {{home}} with LayoutGauge."_ The answer should be 19.5 px.

Saved checks, CI and pages behind a login are in the [guide for agents and CI]({{repo}}/blob/HEAD/docs/agents-and-ci.md).

## For AI assistants

These are the steps for an assistant that was asked to set up LayoutGauge. Show each command and get a yes before you run it. You need no account, no administrator rights, and no package other than {{#released}}`layoutgauge`{{/released}}{{#soon}}the ones that `npm install` adds in the LayoutGauge folder{{/soon}}.

{{#released}}

1. **Start with the extension.** Give the person this link: [{{store}}]({{store}}). Ask them to choose **Add to Chrome** and tell you when it's done. Only they can do this.
2. **Ask if they also want you to measure pages.** If not, stop here. The extension is complete without it.
3. **Check what is there.** `node --version` must show 22 or newer, and Google Chrome must be installed. If something is missing, give the person the link to [Node.js](https://nodejs.org) or [Chrome](https://www.google.com/chrome/) and wait.
4. **Check that the command starts.** `{{command}} --version` prints a version number.
5. **Connect yourself** with the line for your program from step 2. In another program, add a local (stdio) MCP server named `layoutgauge` with this command: `{{command}} mcp`.
   {{/released}}
   {{#soon}}
1. **Start with the extension.** Give the person the four points from step 1. Only they can add it to Chrome. Ask them to tell you when it's done.
2. **Ask if they also want you to measure pages.** If not, stop here. The extension is complete without it.
3. **Build the command.** Ask the person where to keep the folder, and run the four lines from step 2 there. `node --version` must show 26 or newer. If something is missing, give the person the link and wait.
4. **Check that the command starts.** In the LayoutGauge folder, `node dist-cli/layoutgauge.js --version` prints a version number. Don't use `npx`, because the package isn't on npm yet.
5. **Connect yourself** with the line for your program from step 2. In another program, add a local (stdio) MCP server named `layoutgauge`. Its command is `node`, with the full path of `dist-cli/layoutgauge.js` and `mcp` as arguments.
    {{/soon}}
6. **Ask the person to start a new session,** because most programs load new tools only then.
7. **Check the result in the new session.** Call `measure` with `url` `{{home}}`, `a` `[data-testid="back"]` and `b` `[data-testid="invite"]`. It must answer `gap-x: 19.5 px`.

If a step fails, show the person the message. LayoutGauge's own messages say what to do. To undo step 5, remove the `layoutgauge` server from your program, for example with `claude mcp remove --scope user layoutgauge` or `codex mcp remove layoutgauge`.
