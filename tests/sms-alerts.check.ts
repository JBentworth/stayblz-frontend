import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SMS_TYPES,
  emptySmsAlerts,
  formatPhoneDisplay,
  normalizePhoneE164,
  parseSmsAlerts,
} from "../src/notifications/smsAlerts.ts";

test("US numbers become E.164 and print as a local mobile number", () => {
  assert.equal(normalizePhoneE164("8595550199"), "+18595550199");
  assert.equal(normalizePhoneE164("(859) 555-0199"), "+18595550199");
  assert.equal(normalizePhoneE164("+18595550199"), "+18595550199");
  assert.equal(normalizePhoneE164("555"), null);
  assert.equal(formatPhoneDisplay("+18595550199"), "(859) 555-0199");
});

test("sms alert answers read phone, consent, and per-type switches", () => {
  const parsed = parseSmsAlerts({
    phone: "+18595550199",
    optedIn: true,
    enabled: true,
    types: { racing: true, tune_in: false, billing: true },
  });
  assert.equal(parsed.phone, "+18595550199");
  assert.equal(parsed.optedIn, true);
  assert.equal(parsed.enabled, true);
  assert.equal(parsed.types.find((item) => item.key === "tune_in")?.enabled, false);
  assert.equal(parsed.types.find((item) => item.key === "racing")?.enabled, true);
});

test("aliases and a nested sms object still load", () => {
  const parsed = parseSmsAlerts({
    sms: {
      mobile: "8595550199",
      smsOptIn: true,
      smsEnabled: true,
      categories: [{ key: "racing", label: "Racing you follow", enabled: true }],
    },
  });
  assert.equal(parsed.phone, "+18595550199");
  assert.equal(parsed.enabled, true);
  assert.equal(parsed.types[0]?.key, "racing");
});

test("text alerts stay off without a number or consent", () => {
  const parsed = parseSmsAlerts({ phone: null, optedIn: false, enabled: true });
  assert.equal(parsed.enabled, false);
  assert.deepEqual(
    emptySmsAlerts().types.map((item) => item.key),
    DEFAULT_SMS_TYPES.map((item) => item.key),
  );
});
