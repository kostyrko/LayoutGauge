customElements.define(
  "x-card",
  class extends HTMLElement {
    connectedCallback() {
      const root = this.attachShadow({ mode: "open" });
      const styles = new CSSStyleSheet();
      styles.replaceSync(`
        div { position: relative; width: 240px; height: 60px; background: #eee; }
        button { position: absolute; top: 15px; width: 60px; height: 30px; }
        .one { left: 10px; } .two { left: 94px; }`);
      root.adoptedStyleSheets = [styles];
      const box = document.createElement("div");
      for (const name of ["one", "two"]) {
        const button = document.createElement("button");
        button.className = name;
        button.textContent = name;
        box.append(button);
      }
      root.append(box);
    }
  },
);

const byId = (id) => document.getElementById(id);
byId("counter").addEventListener("click", ({ target }) => {
  target.textContent = String(Number(target.textContent) + 1);
});
byId("open-modal").addEventListener("click", () => byId("modal").showModal());

// Tests read this list to prove that the page did not react while the ruler was open.
window.seen = [];
for (const type of ["click", "mousedown", "pointerdown", "touchstart", "keydown", "focusin"]) {
  document.addEventListener(type, () => window.seen.push(type));
}
