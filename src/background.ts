import { WELCOME_HIDDEN } from "./core/name.ts";

// Chrome grants access to one tab when the person clicks the icon or uses the shortcut.
chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return;
  try {
    // Injecting it again closes the ruler. See src/page/main.ts.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["ruler.js"] });
    await welcome(tab.id);
  } catch {
    await explainBlocked(tab.id);
  }
});

async function explainBlocked(tabId: number) {
  await chrome.action.setPopup({ tabId, popup: "blocked.html" });
  try {
    await chrome.action.openPopup();
  } catch {
    // The window lost focus. The badge and tooltip still say that something is wrong.
    await chrome.action.setBadgeText({ tabId, text: "!" });
    await chrome.action.setTitle({
      tabId,
      title: "Chrome doesn't let extensions run on this page",
    });
  } finally {
    await chrome.action.setPopup({ tabId, popup: "" });
  }
}

/** Explains the basics beside the open ruler, until the person asks not to see it again. */
async function welcome(tabId: number) {
  const { [WELCOME_HIDDEN]: hidden } = await chrome.storage.local.get(WELCOME_HIDDEN);
  if (hidden) return;
  const [opened] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => "closeRuler" in globalThis,
  });
  if (opened?.result) await showWelcome(tabId);
}

async function showWelcome(tabId: number) {
  await chrome.action.setPopup({ tabId, popup: "welcome.html" });
  try {
    await chrome.action.openPopup();
  } catch {
    // The window lost focus. The ruler works without the introduction.
  } finally {
    await chrome.action.setPopup({ tabId, popup: "" });
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const { tab } = sender;
  if (tab?.id === undefined) return;
  if (message === "welcome") void showWelcome(tab.id);
  if (message !== "capture") return;
  // Only the tab in front can be captured, so never answer a tab behind it.
  const picture = tab.active
    ? chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" })
    : Promise.reject();
  picture.then(reply, () => reply(null));
  return true;
});
