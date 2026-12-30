// Runs the real ruler on this website, without the extension.
// The ruler only needs these parts of the extension API. Settings last until the page is reloaded.
const stored = {};
const storage = {
  get: async (keys) =>
    Object.fromEntries(keys.filter((key) => key in stored).map((key) => [key, stored[key]])),
  set: async (items) => {
    Object.assign(stored, items);
  },
  clear: async () => {
    for (const key of Object.keys(stored)) delete stored[key];
  },
};

function startRuler() {
  window.chrome ??= {};
  window.chrome.runtime ??= { id: "website" };
  window.chrome.storage ??= { local: storage };
  // Running the script again would close an open ruler.
  if (window.closeRuler) return;
  document.activeElement?.blur();
  document.querySelector("#try")?.scrollIntoView({ block: "start" });
  const script = document.createElement("script");
  script.src = "ruler.js";
  script.onload = () => script.remove();
  document.body.append(script);
}

for (const button of document.querySelectorAll("[data-start-ruler]")) {
  button.addEventListener("click", startRuler);
}

// The label between the two blocks shows their real distance.
const label = document.querySelector("[data-block-gap]");
if (label) {
  const [a, b] = document.querySelectorAll(".block");
  const update = () => {
    const first = a.getBoundingClientRect();
    const second = b.getBoundingClientRect();
    const gap = Math.max(second.left - first.right, second.top - first.bottom);
    label.textContent = `${Math.round(gap * 100) / 100} px`;
  };
  new ResizeObserver(update).observe(a);
  update();
}
