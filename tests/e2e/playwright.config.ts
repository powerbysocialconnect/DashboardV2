import { defineConfig, devices } from "@playwright/test";

// Local-only e2e config. Run with `npm run test:e2e` (needs `npm run dev:stack`).
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Paths resolve from this config file, so keep output at the repo root (both are gitignored).
  outputDir: "../../test-results/e2e",
  reporter: [["list"], ["html", { outputFolder: "../../playwright-report", open: "never" }]],
  use: {
    baseURL: process.env.E2E_DASHBOARD_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
});
