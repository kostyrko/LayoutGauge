// Chrome grants access to one tab when the person clicks the icon or uses the shortcut.
chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return;
  try {
    // Injecting it again closes the ruler. See src/page/main.ts.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["ruler.js"] });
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
