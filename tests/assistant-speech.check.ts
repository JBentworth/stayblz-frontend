import assert from "node:assert/strict";
import { test } from "node:test";
import { pickNaturalEnglishVoice } from "../src/ai/assistantSpeech.ts";

test("natural en-US voices rank above compact or accented English voices", () => {
  const picked = pickNaturalEnglishVoice([
    { name: "English UK Compact", lang: "en-GB", localService: true },
    { name: "Fred Compact", lang: "en-US", localService: true },
    { name: "Karen", lang: "en-AU", localService: true },
    { name: "Samantha", lang: "en-US", localService: true },
    { name: "Google UK English Female", lang: "en-GB", localService: false },
  ]);
  assert.equal(picked?.name, "Samantha");
});

test("Google US English ranks above a generic en-US voice", () => {
  const picked = pickNaturalEnglishVoice([
    { name: "Alex", lang: "en-US", localService: true },
    { name: "Google US English", lang: "en-US", localService: false },
  ]);
  assert.equal(picked?.name, "Google US English");
});
