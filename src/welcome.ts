// The pop-up that introduces the ruler. The ruler is already open on the page behind it.
import { GUIDE_URL, WELCOME_HIDDEN } from "./core/name.ts";

const on = (id: string, action?: () => Promise<unknown>) =>
  document.getElementById(id)?.addEventListener("click", async () => {
    await action?.();
    window.close();
  });

on("start");
on("hide", () => chrome.storage.local.set({ [WELCOME_HIDDEN]: true }));
on("guide", () => chrome.tabs.create({ url: GUIDE_URL }));
on("help", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, "help");
});
