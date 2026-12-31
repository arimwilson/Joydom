import { defineConfig } from "@playwright/test";

// Uses the Chrome that's already on this computer, so there's no browser to download.
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: 5,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  use: { channel: "chrome", trace: "retain-on-failure" },
});
