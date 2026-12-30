// The pop-up that introduces the ruler. The ruler is already open on the page behind it.
import { GUIDE_URL, PRIVACY_URL, WELCOME_HIDDEN } from "./core/name.ts";

const on = (id: string, action?: () => Promise<unknown>) =>
  document.getElementById(id)?.addEventListener("click", async () => {
    await action?.();
    window.close();
  });

on("start");
on("guide", () => chrome.tabs.create({ url: GUIDE_URL }));
on("privacy", () => chrome.tabs.create({ url: PRIVACY_URL }));
on("help", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, "help");
});

// Saved at once, because clicking the page closes the pop-up too.
const hide = document.querySelector<HTMLInputElement>("#hide");
if (hide) {
  hide.addEventListener("change", () =>
    chrome.storage.local.set({ [WELCOME_HIDDEN]: hide.checked }),
  );
  // It is already ticked when someone opens the introduction again from the help.
  chrome.storage.local.get(WELCOME_HIDDEN).then((saved) => {
    hide.checked = !!saved[WELCOME_HIDDEN];
  });
}
