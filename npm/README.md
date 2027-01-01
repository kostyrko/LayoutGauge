# LayoutGauge

An MCP server that lets AI assistants measure spacing on web pages, and a command that runs saved checks by hand or in CI.

- **Exact:** real numbers from the browser, not guesses from a screenshot.
- **Consistent:** the same rules and a clear result every time.
- **Ready to use:** no measuring script to write for each check.

A real answer: `Fail: gap is 19.5 px, expected 16±1 px, so it is 3.5 px too large`

You need [Node.js](https://nodejs.org) 22 or newer and Google Chrome. Nothing else has to be installed first.

## Connect the MCP server

Claude Code:

```bash
claude mcp add --scope user layoutgauge -- npx -y layoutgauge mcp
```

Codex:

```bash
codex mcp add layoutgauge -- npx -y layoutgauge mcp
```

Cursor, in `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "layoutgauge": { "command": "npx", "args": ["-y", "layoutgauge", "mcp"] }
  }
}
```

Start a new session and ask: _"Measure the gap between the Back and Invite buttons on https://kostyrko.github.io/LayoutGauge/ with LayoutGauge."_ The answer should be 19.5 px.

## Run saved checks

Put your checks in `layoutgauge.json`:

```json
{
  "version": 1,
  "checks": [
    {
      "name": "Gap between Back and Next",
      "path": "/",
      "a": "#back",
      "b": "#next",
      "measure": "gap-x",
      "expected": 16,
      "tolerance": 1
    }
  ]
}
```

Then give the address of your site:

```bash
npx -y layoutgauge run --url http://localhost:3000
```

The exit code is 0 when everything passed, 1 when something failed, and 2 when something could not be checked.

The [guide for agents and CI](https://github.com/kostyrko/LayoutGauge/blob/HEAD/docs/agents-and-ci.md) explains every field, CI, and pages behind a login.

## Pick gaps by clicking

The [LayoutGauge extension for Chrome](https://kostyrko.github.io/LayoutGauge/install.html) measures with the same rules. Click two elements, type `16±1`, and copy the check for `layoutgauge.json`. You can use either one without the other.

## Privacy

The command runs on your computer and opens only the pages that you or your assistant name. It returns numbers, selectors, page paths and results, never the page's text. [More about privacy](https://kostyrko.github.io/LayoutGauge/privacy.html).

## Licence

MIT
