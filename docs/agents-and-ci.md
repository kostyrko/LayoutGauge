# Agents and CI

The extension works without anything on this page. Use this to repeat a check from the command line, in CI, or through an AI assistant. You get exact numbers from the browser and the same rules every time, with no measuring script to write.

You need [Node.js](https://nodejs.org) 22 or newer and Google Chrome. Nothing else has to be installed first.

> **Not on npm yet.** For now, [build LayoutGauge](../README.md#build-it-yourself), run `npm install --global .` in its folder and keep the folder. Then use the lines below without `npx -y`, so `npx -y layoutgauge run` becomes `layoutgauge run`.

## Connect an AI assistant

**Claude Code:** run this line in your project.

```bash
claude mcp add layoutgauge -- npx -y layoutgauge mcp
```

**Cursor:** put this in `.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "layoutgauge": { "command": "npx", "args": ["-y", "layoutgauge", "mcp"] }
  }
}
```

Then ask: _"Measure the gap between the Back and Next buttons on http://localhost:3000/cart. It should be 16±1 px."_

| Action             | What it does                                                 |
| ------------------ | ------------------------------------------------------------ |
| `measure`          | Gives every distance and alignment between two elements      |
| `check`            | Compares one of them with a target                           |
| `run_saved_checks` | Runs your `layoutgauge.json`, for example after a CSS change |

## Your first saved check

This goes from an empty folder to a failing check, and then a passing one.

1. Make a page with a gap of 12 px, and a check that expects 16.

   ```bash
   mkdir spacing-demo && cd spacing-demo
   cat > index.html <<'END'
   <!doctype html>
   <link rel="stylesheet" href="style.css">
   <div class="bar"><button id="back">Back</button><button id="next">Next</button></div>
   END
   echo '.bar { display: flex; gap: 12px }' > style.css
   cat > layoutgauge.json <<'END'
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
   END
   ```

2. Serve the page. Leave this running, and open a second terminal in the same folder.

   ```bash
   npx -y http-server -p 8080
   ```

3. Run the check. It fails.

   ```bash
   npx -y layoutgauge run --url http://localhost:8080
   ```

   ```text
   Fail: Gap between Back and Next: gap is 12 px, expected 16±1 px, so it is 4 px too small
     A: #back
     B: #next
     Page: /, 1280 × 800, gap-x
   0 passed, 1 failed, 0 could not be checked
   ```

4. Fix the gap and run it again. It passes.

   ```bash
   echo '.bar { display: flex; gap: 16px }' > style.css
   npx -y layoutgauge run --url http://localhost:8080
   ```

## The file

You don't have to write it by hand. Check a gap in the extension and press `Shift+K` to copy it as an entry.

`run` reads `layoutgauge.json` in the current folder, or the file you name: `layoutgauge run checks/cart.json --url …`. A file with a mistake is refused, with the line that is wrong.

| Field       | Meaning                                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`      | Shown in the result                                                                                                                                  |
| `path`      | The page's path, such as `/cart`, without `?` or `#`. You give the site's address with `--url`, so one file works for local, staging and live sites. |
| `a`, `b`    | CSS selectors that match one element each. `>>>` with a space on both sides steps into an open shadow root.                                          |
| `measure`   | What to check, from the list below                                                                                                                   |
| `expected`  | Pixels. Only alignment can be below 0.                                                                                                               |
| `tolerance` | Allowed difference in pixels. 0 if left out.                                                                                                         |
| `viewport`  | Window size, such as `{ "width": 390, "height": 844 }`. 1280 × 800 if left out.                                                                      |

| `measure`                                                | Checks                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| `gap-x`, `gap-y`                                         | The gap across or down                                           |
| `inset-left`, `inset-top`, `inset-right`, `inset-bottom` | The distance from an element to the one around it                |
| `align-left`, `align-center`, `align-right`              | How far B is to the right of A, comparing those edges or centres |
| `align-top`, `align-middle`, `align-bottom`              | How far B is below A                                             |

## Results

| Exit code | Meaning                                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Every check passed                                                                                                                        |
| 1         | At least one check failed                                                                                                                 |
| 2         | Nothing failed, but something could not be checked: an element is missing or matches several, the page did not open, or the file is wrong |

A distance that no longer exists is a fail. For example, `gap-x` fails when B wraps below A.

## In CI

GitHub's Ubuntu machines already have Node.js and Chrome. Start your site, then run the checks:

```yaml
- run: npm start &
- run: npx -y wait-on http://localhost:3000
- run: npx -y layoutgauge run --url http://localhost:3000
```

For results that don't change on their own, name an exact version, such as `layoutgauge@1.0.0`.

## Pages behind a login

1. Sign in once. A Chrome window opens. Sign in there, then press Enter in the terminal.

   ```bash
   npx -y layoutgauge login https://staging.example.com --auth ~/.layoutgauge/staging.json
   ```

2. Use the file with `run`, or when you connect an assistant.

   ```bash
   npx -y layoutgauge run --url https://staging.example.com --auth ~/.layoutgauge/staging.json
   ```

   ```bash
   claude mcp add layoutgauge -- npx -y layoutgauge mcp --auth ~/.layoutgauge/staging.json
   ```

- **Treat the file like a password.** Anyone who has it can use your account. Keep it outside the repository, and use a test account. In CI, write it from a secret to a temporary folder.
- **An assistant with `--auth` opens pages as you.** It gets numbers back, not the page's text.
- **When the sign-in expires,** checks say that the site opened another page. Run the `login` line again.
- **Not every login can be saved.** Sites that keep the sign-in in the tab's session storage need it again each time, and some sign-in pages refuse a browser opened by a program.

## When the number differs from the extension

Both use the same code, so first compare the window size. The command also hides scrollbars and measures at 100% zoom on a standard screen. A visible scrollbar makes a fluid page about 15 px narrower.

[How we measure](how-we-measure.md) explains the rest.
