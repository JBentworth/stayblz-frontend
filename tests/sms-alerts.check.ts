import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_CONSENT_TEXT,
  emptySmsAlerts,
  formatPhoneDisplay,
  normalizePhoneE164,
  parseSmsAlerts,
  smsStatusNote,
} from "../src/notifications/smsAlerts.ts";

test("US numbers become E.164 and print as a local mobile number", () => {
  assert.equal(normalizePhoneE164("8595550199"), "+18595550199");
  assert.equal(normalizePhoneE164("(859) 555-0199"), "+18595550199");
  assert.equal(normalizePhoneE164("+18595550199"), "+18595550199");
  assert.equal(normalizePhoneE164("555"), null);
  assert.equal(formatPhoneDisplay("+18595550199"), "(859) 555-0199");
});

test("sms alert answers read phone, consent, and sending state", () => {
  const parsed = parseSmsAlerts({
    sms: true,
    phone: "+18595550199",
    alertsOptedIn: true,
    carrierOptedOut: false,
    consentText: "I agree to receive Stayblz alert texts.",
    sendingReady: false,
  });
  assert.equal(parsed.phone, "+18595550199");
  assert.equal(parsed.alertsOptedIn, true);
  assert.equal(parsed.sendingReady, false);
  assert.match(smsStatusNote(parsed), /isn't sending text alerts yet/);
  assert.doesNotMatch(smsStatusNote(parsed), /sendingReady/);
});

test("STOP keeps the number and turns alerts off", () => {
  const parsed = parseSmsAlerts({
    phone: "+18595550199",
    alertsOptedIn: false,
    carrierOptedOut: true,
    sendingReady: true,
  });
  assert.equal(parsed.phone, "+18595550199");
  assert.equal(parsed.alertsOptedIn, false);
  assert.equal(parsed.carrierOptedOut, true);
  assert.match(smsStatusNote(parsed), /replied STOP/);
});

test("empty settings stay opted out", () => {
  assert.equal(emptySmsAlerts().alertsOptedIn, false);
  assert.equal(parseSmsAlerts({ phone: null, alertsOptedIn: true }).alertsOptedIn, false);
});

test("default consent text includes the 10DLC disclosures", () => {
  assert.match(DEFAULT_CONSENT_TEXT, /Message frequency varies/);
  assert.match(DEFAULT_CONSENT_TEXT, /Message and data rates may apply/);
  assert.match(DEFAULT_CONSENT_TEXT, /Reply STOP to opt out/);
  assert.match(DEFAULT_CONSENT_TEXT, /HELP for help/);
  assert.equal(emptySmsAlerts().consentText, DEFAULT_CONSENT_TEXT);
});
