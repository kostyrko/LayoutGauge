# How we measure

Use this page when a number surprises you. You can repeat each example on any page.

## Units and rounding

- **CSS pixels.** The same unit as in your stylesheet. A sharper screen or browser zoom doesn't change the result.
- **At most two decimals are shown.** The verdict uses the full number.
- **A tiny allowance of 1/64 px.** Chrome places elements in steps of that size. A CSS gap of `15.9px` becomes 15.890625 px, and should still pass `16±0.1`.

## Which box

Distances go from border box to border box. Padding and borders belong to the element, and margins don't.

| Copied results say | What was measured                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Border box         | The element with its padding and border                                                                                                                             |
| Inline box         | A link or text inside a line. Its box can be smaller than the line, so it may start a few pixels lower than its neighbours. Press `↑` to select the parent instead. |
| Bounding box       | The straight box around a rotated or skewed element, or around text that wraps. A 100 × 100 square rotated by 45° measures 141.42 × 141.42.                         |

## Distances

| Position                             | Result                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Side by side, or one above the other | One distance, across or down                                                                                                    |
| Diagonal                             | Both distances. You choose which one to check.                                                                                  |
| Touching                             | "Touching", with a line where they meet. A target of `0` passes.                                                                |
| Overlapping                          | "Overlapping", with the size of the overlap. A distance check always fails, even with a target of `0`, because there is no gap. |
| One inside the other                 | Four inner distances: left, top, right and bottom. You choose which one to check.                                               |

A gap can come from a margin, padding, `gap` or an empty element. To see which, press `S` for spacing or `F` for flex and grid.

## Targets

`16±1` passes from 15 to 17, including both ends. A failed check says "too large" or "too small". In a copied result, the difference is measured minus expected, so `+3.5 px` means the gap is 3.5 px too large.

You can type `16`, `16±1`, `16+-1`, `16+/-1` or `16,5±0,5`.

## Alignment

Alignment compares the same edge or centre of both elements. A positive number means B is further right or further down than A.

## Position

X and Y start at the top left corner of the page, not of the window. They don't change while you scroll the page.

## Known limits

- **Frames:** content inside an embedded frame can't be measured.
- **Closed shadow roots:** only the outer element can be selected.
- **Hover menus:** a menu that needs the pointer over it closes while you measure. Keep it open with DevTools: _Elements → :hov → :hover_.
- **Letters:** the ruler measures boxes, not the visible edge of a letter or of an icon inside its image.
- **3D transforms:** you get the bounding box on screen.
