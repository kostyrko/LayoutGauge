# Changelog

## 1.0.0 (not released)

The first public version. LayoutGauge is a ruler for web pages: click two elements, type a target such as `16±1`, and see whether the spacing passes.

**Measure**

- See the exact gap between two elements, also when they touch, overlap or sit inside each other.
- Check a gap or an alignment against a target.
- Check every gap in a row, list or grid at once, and see which ones are off.
- Scan the page for margins, padding and gaps that are off your spacing scale.
- See the size, position, margins, padding, flex and grid details of an element.

**Look closer**

- Check both directions at once with a crosshair, and enlarge single pixels with a magnifier.
- Draw boxes and lines, and show column guides, baseline guides and outlines.
- Measure over modals, in device mode and inside open shadow roots.

**Share the result**

- Copy it for a ticket or for an AI assistant.
- Save a screenshot with the lines and the result on it.
- Copy a check as a saved check or as a Playwright test.

**Optional, for AI assistants and CI**

This part isn't in the ZIP. You [build it from the code](https://github.com/kostyrko/LayoutGauge#build-it-yourself).

- Save checks in a `layoutgauge.json` file and run them with one command, by hand or in CI.
- Let AI assistants measure, check and run saved checks through an MCP server.
- Check pages behind a login with a saved sign-in.
