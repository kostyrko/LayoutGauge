# Copy a result

![Copy for AI is clicked after a failed check](images/copy-a-result.gif)

| For                    | Button          | Key       |
| ---------------------- | --------------- | --------- |
| A ticket or a chat     | **Copy result** | `C`       |
| An AI coding assistant | **Copy for AI** | `Shift+C` |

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

Neither copy contains the page's text, form values or address. They do contain ids, class names and test ids, which the site's developers chose. Check them before you share a result from a confidential project.

If the page blocks copying, the text appears in a small window with everything selected. Press `Ctrl+C`, or `⌘C` on a Mac.
