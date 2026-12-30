# 001: The overlay moves into an open modal

30 December 2026. Accepted.

## Problem

When a page calls `showModal()`, the browser puts the dialog in its top layer and makes everything outside it inert. An overlay outside the dialog is covered, gets no clicks and can't take keyboard focus, so nobody could type a target.

## Options

| Option                                                          | Result                                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Move the overlay into the open modal, as a popover**          | Lines are above the modal. Typing, buttons and screen readers work as usual.              |
| Capture keys and clicks on `window` and draw our own text field | Works for clicks, but we would have to rebuild caret, selection, paste and accessibility. |
| Close or change the page's modal                                | Changes what the person is measuring.                                                     |

## Decision

The overlay is one element with `popover="manual"`. On every frame it checks which modal is on top. It moves into that modal, or back under `<html>` when none is open. If another popover opens above it, it closes and reopens to get back on top.

`tests/browser/everywhere.spec.ts` covers a modal opened before and after the ruler.

## Consequences

- While a modal is open, it has one extra child. A rule such as `:last-child` could match differently until the ruler closes.
- Clicking the ruler's buttons can close a page's `popover="auto"`, because the browser treats that as a click outside. Measuring inside the popover works.
- A page script that listens on `window` in the capture phase before the ruler opens still sees events. All other page listeners don't.
