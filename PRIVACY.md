# Privacy

Last changed: 30 December 2026.

**LayoutGauge sends nothing to us or to anyone else.** It makes no network requests, and has no account, no advertising and no usage statistics.

## What it looks at on websites

It has no standing access to websites. Only when you click its icon or press its shortcut, Chrome lets it look at the page in front of you. It then uses:

- **Elements:** their position, size, styles, ids, class names and test ids, to measure them and name them.
- **The whole page's spacing,** only when you start the scan: the margins, padding and gaps of every element. The list is gone when you close the scan.
- **Pictures of the visible part of the page,** while the magnifier is on. They stay in memory, and are dropped when you turn it off.
- **A screenshot,** only when you ask for one. It is saved to your downloads. It shows the page, including any private data on it, so look at it before you share it.

## What it keeps

These stay in Chrome on your computer:

- the last target you typed
- the spacing scale for the page scan
- which sections of the element card are open
- how much the magnifier enlarges
- that you don't want to see the introduction again
- column and baseline settings, together with the site's host name, such as `example.com`, so that they return when you open the ruler there again

**How to delete it.** Press `Shift+L` in the ruler and choose _Clear all saved settings_. Removing the extension deletes them too. Screenshots that you saved stay until you delete them.

## What it copies

Text goes to your clipboard only when you ask for it. It never contains the page's text, form values or full address. It can contain ids, class names and test ids chosen by the site's developers.

A saved check and a Playwright test also hold the page's path, such as `/cart`, without the site's name or anything after `?` or `#`. The card shows the path before you copy it. Other programs on your computer can read the clipboard.

## The kinds of data, in the store's words

The Chrome Web Store asks which kinds of data an extension handles, also if they never leave your computer. For LayoutGauge these are:

| Kind            | What it is here                                                                          | Kept                                              |
| --------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Web history     | The host name of a site where you changed the guides, and the page's path in some copies | Only the host name                                |
| Website content | What it reads from elements, the magnifier's pictures and your screenshots               | No, except the screenshots and copies you ask for |

None of it is sent to us or to anyone else, sold, or used for anything but measuring and checking the layout of pages.

## The command and agent server

These are optional and separate from the extension. They run on your computer, and open only the pages that you or your AI assistant name.

- **What they return:** numbers, selectors, page paths and verdicts. Never the page's text. Your AI assistant sends what it receives to its own provider.
- **What they store:** nothing, unless you run `layoutgauge login`. That saves your sign-in to the file you name, readable only by your user account. It works like a password. Delete the file to remove it.

## This website

The website has no usage statistics. GitHub hosts it, and logs visitors' IP addresses for security.

## Google's rules

LayoutGauge uses information from Chrome only for the measurements and checks you choose. This use complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Questions and changes

Ask in [GitHub Issues](https://github.com/kostyrko/LayoutGauge/issues). Issues are public, so leave out private addresses and pictures of real data. Changes to this page are visible in its [history](https://github.com/kostyrko/LayoutGauge/commits/HEAD/PRIVACY.md).
