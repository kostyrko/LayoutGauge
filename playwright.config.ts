import { defineConfig } from "@playwright/test";

export default defineConfig({
  reporter: "list",
  fullyParallel: true,
  workers: 4,
  projects: [
    { name: "browser", testDir: "./tests/browser" },
    { name: "guide", testDir: "./docs/guide" },
  ],
  use: { trace: "off" },
});
