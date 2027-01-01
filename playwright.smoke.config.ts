import { defineConfig } from "@playwright/test";

process.env.TZ = "America/Denver";

const baseURL = process.env.SMOKE_BASE_URL || "https://stayblz-app.com";

export default defineConfig({
  testDir: "./tests/smoke",
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  globalTimeout: 180_000,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: "smoke-results.json" }],
    ["html", { open: "never", outputFolder: "playwright-report" }],
  ],
  use: {
    baseURL,
    browserName: "chromium",
    timezoneId: "America/Denver",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "off",
  },
  projects: [
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "phone-390",
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
  ],
});
