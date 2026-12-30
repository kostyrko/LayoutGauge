# Check a whole row or page

## Every gap in a row

![A row of four plans is clicked, and one of its three gaps is off](images/check-a-row.gif)

1. Press `R`, or choose **Row**.
2. Point at an item of a row, list or grid. Every item that belongs to it is outlined.
3. Click it. Each gap gets its number.
4. Type one target, such as `16`, and press `Enter`.

The card lists only the gaps that are off. Click one to see it on the page, and click it again to let go of it.

**Wrong items?** Press `↑` for a larger row or `↓` for a smaller one.

**Several lines?** Items that wrap have gaps across and down. Choose **Across** or **Down** when each needs its own target. Two lines count as one gap, measured where they come closest.

Items are neighbours of the same kind. In a mixed row, such as buttons with a divider, all of them count. Masonry layouts, where columns don't line up, can give gaps that don't mean anything.

## Spacing that is off your scale

![The scan finds a 6 px margin and shows it on the page](images/scan-a-page.gif)

Press `W`, or choose **Scan**. The list shows the margins, padding and gaps on the page that are not on your spacing scale. It is a list of things to look at, not a pass or fail.

- **Scale:** `4` means every multiple of 4 px. A list such as `4, 8, 16` means only those sizes.
- **See it:** click a finding. The element is outlined, and the space is coloured. `‹` and `›` go through the others.
- **Hide it:** hidden findings stay away until you close the scan.

Elements with the same tag and first class are listed together. The scan reads what the CSS says. It leaves out:

- zero and 1 px, which usually makes room for a border
- `auto` margins, which centre an element, and percentages
- elements that are not shown, and embedded frames

Sizes that follow the window, such as `clamp()` or `2vw`, are listed with their current size. So are the browser's own margins and padding, for example on headings and buttons without a style.
