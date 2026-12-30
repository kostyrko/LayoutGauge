import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  reporter: "list",
  fullyParallel: true,
  workers: 4,
  use: { trace: "off" },
});
