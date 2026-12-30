# Copy a result

![Copy for AI is clicked after a failed check](images/copy-a-result.gif)

| For                                              | Button                  | Key       |
| ------------------------------------------------ | ----------------------- | --------- |
| A ticket or a chat                               | **Copy result**         | `C`       |
| An AI coding assistant                           | **Copy for AI**         | `Shift+C` |
| A picture for a ticket                           | **Screenshot**          | `Shift+S` |
| [Repeating the check later](../agents-and-ci.md) | **Copy saved check**    | `Shift+K` |
| A Playwright project                             | **Copy for Playwright** | `Shift+P` |

Copy for AI names both elements by selector, so an assistant can find them in the code:

```text
Spacing check: FAIL
A: [data-testid="back"] (border box)
B: [data-testid="next"] (border box)
Axis: horizontal, right edge of A to left edge of B
Measured: 19.5 px
Expected: 16 ± 1 px
Difference: +3.5 px
Viewport: 1280 × 800 CSS px
Fix the gap, then measure it again.
```

Nothing is sent anywhere. The text goes to your clipboard, and you decide where to paste it.

Copies never contain the page's text, form values or full address. They do contain ids, class names and test ids, which the site's developers chose. Check them before you share a result from a confidential project.

## Screenshot

The picture shows the visible part of the page with the lines and the result, and is saved to your downloads. It shows the page itself, so check it for private data before you share it. Screenshots work in the installed extension, not in the ruler on the website.

## Repeat a check

After a check, the card also offers **Copy saved check** and **Copy for Playwright**. Both hold the page's path, such as `/cart`, which the card shows first. The site's name and anything after `?` or `#` are left out.

Paste a saved check between the square brackets of a file named `layoutgauge.json`, with a comma between two checks:

```json
{
  "version": 1,
  "checks": []
}
```

[Agents and CI](../agents-and-ci.md) explains how to run it. A Playwright test needs nothing from LayoutGauge. Set `baseURL` in your Playwright settings to the site's address.

If the page blocks copying, the text appears in a small window with everything selected. Press `Ctrl+C`, or `⌘C` on a Mac.
