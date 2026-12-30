# Privacy

LayoutGauge doesn't collect anything. It makes no network requests, has no account and has no usage statistics.

**What it can see.** Only the page where you open it, and only from that moment. It has no standing access to websites.

**The page scan.** When you start it, it reads the margins, padding and gaps of every element on the page. The list is gone when you close the scan.

**The magnifier.** While it is on, Chrome takes pictures of the visible part of the page, so that it can be enlarged. They stay in memory, are never saved or sent, and are dropped when you turn the magnifier off.

**Screenshots.** Chrome takes one only when you ask for it, and it is saved to your downloads. It shows the visible part of the page, including any private data on it, so look at it before you share it.

**What it stores.** These stay in Chrome on your computer:

- the last target you typed
- the spacing scale for the page scan
- which sections of the element card are open
- how much the magnifier enlarges
- that you don't want to see the introduction again
- column and baseline settings, together with the site's host name, such as `example.com`

**How to delete it.** Press `Shift+L` in the ruler and choose _Clear all saved settings_. Removing the extension deletes them too.

**What it copies.** Text goes to your clipboard only when you ask for it. It never contains the page's text, form values or full address. A saved check and a Playwright test hold the page's path, such as `/cart`, without the site's name or anything after `?` or `#`. The card shows the path before you copy it. It can contain ids, class names and test ids chosen by the site's developers.

## The command and agent server

These are optional and separate from the extension. They run on your computer, and open only the pages that you or your AI assistant name.

- **What they return:** numbers, selectors, page paths and verdicts. Never the page's text. Your AI assistant sends what it receives to its own provider.
- **What they store:** nothing, unless you run `layoutgauge login`. That saves your sign-in to the file you name, readable only by your user account. It works like a password. Delete the file to remove it.
