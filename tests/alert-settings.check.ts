import assert from "node:assert/strict";
import test from "node:test";
import { alertRefId, promptAllowed, rememberPromptDismissed, PROMPT_GAP_MS } from "../src/alerts/alertContract.ts";
import { promptTitle } from "../src/alerts/alertPrompt.ts";

test("alert refs keep the delivery id from alert:<id> and from a bare id", () => {
  assert.equal(alertRefId("alert:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(alertRefId("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"), "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(alertRefId("welcome"), null);
});

test("a dismissed push prompt stays quiet for 7 days", () => {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  Object.defineProperty(globalThis, "localStorage", { value: localStorage, configurable: true });
  const now = 1_700_000_000_000;
  assert.equal(promptAllowed(now), true);
  rememberPromptDismissed(now);
  assert.equal(promptAllowed(now + PROMPT_GAP_MS - 1), false);
  assert.equal(promptAllowed(now + PROMPT_GAP_MS), true);
});

test("following a horse asks about that horse by name", () => {
  assert.equal(promptTitle({ reason: "follow", horseName: "Daybreak" }), "Want an alert when Daybreak runs?");
});
