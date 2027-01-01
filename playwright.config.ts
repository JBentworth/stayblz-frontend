import { defineConfig } from '@playwright/test';

// The test runner's own clock (new Date().getHours(), toLocaleDateString… inside spec files) runs in Utah time too, so
// what a test works out always matches what the page shows, whatever the developer's computer zone is. Workers load
// this file, so they get it as well.
process.env.TZ = 'America/Denver';

export default defineConfig({
  testDir: './tests',
  // Prod smoke talks to a live base URL and must not start the local Vite server.
  testIgnore: ['**/smoke/**'],
  // Keep local browser QA modest on the shared development PC.
  workers: 1,
  // Stayblz shows Utah (Mountain) time on every device; the browsers run on a Utah clock like the runner above.
  // tests/time-zone.spec.ts checks a device in another zone (Manila) still sees Mountain time.
  use: { baseURL: 'http://127.0.0.1:5178', browserName: 'chromium', timezoneId: 'America/Denver' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5178 --strictPort',
    url: 'http://127.0.0.1:5178',
    reuseExistingServer: false,
    // Same-origin API whatever a developer's .env says, so tests can read every response header
    // (a cross-origin API hides headers such as Retry-After from the page).
    env: { VITE_API_URL: 'http://127.0.0.1:5178' }
  }
});
