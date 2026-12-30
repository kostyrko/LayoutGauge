# 002: How tests click the toolbar icon

30 December 2026. Accepted.

`activeTab` gives access only after a real use of the extension, so a test that injects the script itself would hide a missing permission. Tests use Chromium's `Extensions.triggerAction` command, which runs the toolbar action on a tab and grants `activeTab` like a click.

A click before the service worker has started for the first time is lost. The test setup waits for the worker.

**Still checked by hand:** the keyboard shortcut, DevTools device mode with the DevTools window open, and VoiceOver. Browser zoom at 80%, 125% and 200% is automated through `chrome.tabs.setZoom`.
