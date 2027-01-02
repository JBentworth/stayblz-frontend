import { defineConfig } from "@playwright/test";

process.env.TZ = "America/Denver";

/** Opt-in live checks against stayblz-app.com. Not part of the local mocked suite. */
export default defineConfig({
  testDir: "./tests/live",
  outputDir: "./test-results",
  workers: 1,
  timeout: 180_000,
  use: {
    baseURL: process.env.STAYBLZ_LIVE_BASE_URL || "https://stayblz-app.com",
    browserName: "chromium",
    timezoneId: "America/Denver",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
