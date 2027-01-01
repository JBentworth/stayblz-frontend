import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PASSKEY_PROMPT_DISMISS_MS,
  promptDismissed,
  shouldOfferPasskeySetup,
  thisDeviceRegistered,
} from "../src/components/auth/passkeyPrompt.ts";

const ready = {
  passkeysOn: true,
  platformReady: true,
  dismissed: false,
  justUsedPasskey: false,
  passkeys: [] as { id: string }[],
  deviceId: "",
};

test("offers setup when this device can use a passkey and none is saved yet", () => {
  assert.equal(shouldOfferPasskeySetup(ready), true);
});

test("does not offer setup when passkeys are off, the device cannot confirm, or Face ID was just used", () => {
  assert.equal(shouldOfferPasskeySetup({ ...ready, passkeysOn: false }), false);
  assert.equal(shouldOfferPasskeySetup({ ...ready, platformReady: false }), false);
  assert.equal(shouldOfferPasskeySetup({ ...ready, justUsedPasskey: true }), false);
  assert.equal(shouldOfferPasskeySetup({ ...ready, dismissed: true }), false);
});

test("does not offer setup when this device's passkey is already on the account", () => {
  assert.equal(thisDeviceRegistered([{ id: "phone-1" }], "phone-1"), true);
  assert.equal(
    shouldOfferPasskeySetup({ ...ready, passkeys: [{ id: "phone-1" }], deviceId: "phone-1" }),
    false,
  );
});

test("still offers setup when the account has another device's passkey", () => {
  assert.equal(
    shouldOfferPasskeySetup({ ...ready, passkeys: [{ id: "mac-1" }], deviceId: "" }),
    true,
  );
});

test("Not now stays dismissed for 30 days", () => {
  const now = Date.parse("2027-01-01T00:00:00.000Z");
  assert.equal(promptDismissed(now, String(now - PASSKEY_PROMPT_DISMISS_MS + 1000)), true);
  assert.equal(promptDismissed(now, String(now - PASSKEY_PROMPT_DISMISS_MS - 1000)), false);
  assert.equal(promptDismissed(now, ""), false);
});
