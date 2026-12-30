// Each script is built on its own as an IIFE: Chrome injects ruler.js as a classic script,
// and injecting it a second time must not redeclare top-level names.
import { resolve } from "node:path";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
const scripts = {
  background: "src/background.ts",
  ruler: "src/page/main.ts",
  welcome: "src/welcome.ts",
};

for (const [index, [name, entry]] of Object.entries(scripts).entries()) {
  await build({
    root,
    configFile: false,
    logLevel: "warn",
    publicDir: index === 0 ? "public" : false,
    build: {
      target: "chrome127",
      emptyOutDir: index === 0,
      minify: false,
      lib: { entry: resolve(root, entry), formats: ["iife"], name, fileName: () => `${name}.js` },
    },
  });
}
