import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../src/api.ts";
import { DEGRADED_STAKES_NOTICE, parseAssistantDegraded, parseAssistantTurn, parseAssistantUsage, splitStoredStakesCard } from "../src/ai/assistantParse.ts";
import { DRAFT_AI_UNAVAILABLE, draftFailure } from "../src/ai/noteDraftFailure.ts";
import { NATURAL_VOICE_NOTICE, takeNaturalVoiceNotice } from "../src/ai/assistantSpeech.ts";

test("assistant turns read remaining quota from usage aliases", () => {
  const nested = parseAssistantTurn({
    reply: "The farrier comes Friday.",
    usage: { creditsUsed: 13, creditsRemaining: 87, includedCredits: 100 },
  });
  assert.equal(nested?.usage?.remaining, 87);
  assert.equal(nested?.usage?.used, 13);
  const top = parseAssistantUsage({ remaining: 42, creditsUsed: 58 });
  assert.equal(top?.remaining, 42);
  assert.equal(parseAssistantTurn({ reply: "No quota here." })?.usage, null);
});

test("degraded stakes replies keep a notice whether or not the field is present", () => {
  const flagged = parseAssistantDegraded({
    degraded: true,
    notice: "Live search unavailable — showing Stayblz data",
  });
  assert.equal(flagged.degraded, true);
  assert.equal(flagged.notice, "Live search unavailable — showing Stayblz data");
  const fallback = parseAssistantTurn({ reply: "These stakes are on the Stayblz card for this weekend.", degraded: true });
  assert.equal(fallback?.degraded, true);
  assert.equal(fallback?.notice, DEGRADED_STAKES_NOTICE);
  const plain = parseAssistantTurn({ reply: "These stakes are on the Stayblz card for this weekend." });
  assert.equal(plain?.degraded, false);
  assert.equal(plain?.notice, null);
  const split = splitStoredStakesCard("Live search missed.\n\nThese stakes are on the Stayblz card for this weekend:\n\n- Oaklawn");
  assert.equal(split?.before, "Live search missed.");
  assert.match(split?.card ?? "", /Stayblz card/);
});

test("degraded stallion comparison table replies keep the notice", () => {
  const turn = parseAssistantTurn({
    degraded: true,
    notice: "Live search unavailable — showing Stayblz data",
    table: "| Stallion | Stud Fee |\n| --- | --- |\n| Curlin | $250,000 |",
  });
  assert.equal(turn?.degraded, true);
  assert.equal(turn?.notice, "Live search unavailable — showing Stayblz data");
  assert.match(turn?.reply ?? "", /Curlin/);
});

test("note draft 503 and ai_unavailable prefer a clear backend message or the manual fallback", () => {
  const vague = draftFailure(new ApiError(503, "Stayblz AI couldn't finish that. Try again.", "ai_unavailable", 0, { error: "Stayblz AI couldn't finish that. Try again.", code: "ai_unavailable" }));
  assert.equal(vague.manual, true);
  assert.equal(vague.text, DRAFT_AI_UNAVAILABLE);
  const specific = draftFailure(new ApiError(503, "The model key is not configured.", "ai_unavailable", 0, { error: "The model key is not configured.", code: "ai_unavailable" }));
  assert.equal(specific.text, "The model key is not configured.");
  assert.equal(specific.manual, true);
  const generic = draftFailure(new ApiError(503, "database exploded", undefined, 0, { error: "database exploded" }));
  assert.equal(generic.text, DRAFT_AI_UNAVAILABLE);
  assert.equal(generic.manual, true);
});

test("the natural voice notice is claimed once per session", () => {
  assert.equal(NATURAL_VOICE_NOTICE, "Natural voice unavailable — using device voice");
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: sessionStorage });
  assert.equal(takeNaturalVoiceNotice(), true);
  assert.equal(takeNaturalVoiceNotice(), false);
});
