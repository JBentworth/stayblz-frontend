import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("old alert settings route redirects to the grouped Notifications page", () => {
  const page = readFileSync(new URL("../src/alerts/AlertSettingsPage.tsx", import.meta.url), "utf8");
  assert.match(page, /Navigate to=\{`\/account\/notifications/);
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /path="\/settings\/notifications"/);
  assert.match(app, /path="\/account\/notifications"/);
});

test("SMS settings hide the form when the alerts route is missing", () => {
  const sms = readFileSync(new URL("../src/notifications/SmsAlertSettings.tsx", import.meta.url), "utf8");
  assert.match(sms, /if \(ready && missing\) return null/);
});
