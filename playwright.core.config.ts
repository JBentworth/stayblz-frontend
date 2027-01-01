import { defineConfig } from "@playwright/test";

process.env.TZ = "America/Denver";

export default defineConfig({
  testDir: "./tests/core",
  workers: 1,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never" }]],
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.03,
      animations: "disabled",
    },
  },
  use: {
    baseURL: "http://127.0.0.1:5178",
    browserName: "chromium",
    timezoneId: "America/Denver",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5178 --strictPort",
    url: "http://127.0.0.1:5178",
    reuseExistingServer: false,
    env: { VITE_API_URL: "http://127.0.0.1:5178" },
  },
});
