// Builds the command and agent server into dist-cli. The extension in dist stays separate.
import { resolve } from "node:path";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
const outDir = "dist-cli";

await build({
  root,
  configFile: false,
  logLevel: "warn",
  publicDir: false,
  build: {
    ssr: resolve(root, "src/cli/main.ts"),
    outDir,
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rolldownOptions: {
      output: { entryFileNames: "layoutgauge.js", chunkFileNames: "[name].js" },
    },
  },
});

// Runs inside the measured page, so it is one classic script.
await build({
  root,
  configFile: false,
  logLevel: "warn",
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: false,
    target: "chrome127",
    minify: false,
    lib: {
      entry: resolve(root, "src/page/read.ts"),
      formats: ["iife"],
      name: "layoutgaugePage",
      fileName: () => "page.js",
    },
  },
});
