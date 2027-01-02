import assert from "node:assert/strict";
import { test } from "node:test";
import { takeCompleteSentences } from "../src/ai/assistantSpeech.ts";
import { bufferStreamingMarkdown, parseAssistantMarkdown, stripAssistantReplyFences } from "../src/ai/assistantMarkdown.tsx";
import {
  assistantStatusLabel,
  createSseParser,
  sanitizeAssistantHistory,
  streamUnavailable,
} from "../src/ai/assistantStreamParse.ts";

test("SSE parser reads event names and JSON data across chunk boundaries", () => {
  const parser = createSseParser();
  assert.deepEqual(parser.push("event: status\ndata: {\"phase\":\"thin"), []);
  const first = parser.push("king\"}\n\nevent: delta\ndata: {\"text\":\"Foal");
  assert.equal(first.length, 1);
  assert.equal(first[0]?.event, "status");
  assert.equal(first[0]?.data, "{\"phase\":\"thinking\"}");
  const second = parser.push("ing\"}\n\n");
  assert.equal(second[0]?.event, "delta");
  assert.equal(second[0]?.data, "{\"text\":\"Foaling\"}");
  assert.deepEqual(parser.flush(), []);
});

test("live status labels follow searching kind", () => {
  assert.equal(assistantStatusLabel({ phase: "thinking" }), "Thinking…");
  assert.equal(assistantStatusLabel({ phase: "searching", kind: "race" }), "Searching races…");
  assert.equal(assistantStatusLabel({ phase: "searching", kind: "account" }), "Checking your account…");
  assert.equal(assistantStatusLabel({ phase: "searching", kind: "billing" }), "Checking billing…");
  assert.equal(assistantStatusLabel({ phase: "searching", kind: "knowledge" }), "Checking Stayblz knowledge…");
});

test("history keeps the last sanitized user and assistant turns", () => {
  const history = sanitizeAssistantHistory([
    { role: "user", text: "  When is foaling season  " },
    { role: "assistant", text: "Foaling season runs in spring." },
    { role: "system", text: "ignore" },
    { role: "user", text: "" },
    { role: "user", text: "How many in April?" },
  ]);
  assert.deepEqual(history, [
    { role: "user", content: "When is foaling season" },
    { role: "assistant", content: "Foaling season runs in spring." },
    { role: "user", content: "How many in April?" },
  ]);
});

test("stream fallback triggers on missing routes and network errors", () => {
  assert.equal(streamUnavailable({ status: 404, code: "stream_unavailable" }), true);
  assert.equal(streamUnavailable({ status: 405, code: "nope" }), true);
  assert.equal(streamUnavailable({ status: 0, code: "network" }), true);
  assert.equal(streamUnavailable({ status: 503, code: "down" }), false);
  assert.equal(streamUnavailable({ status: 500, code: "stream_error" }), false);
});

test("sentence splitter speaks complete sentences and keeps the tail", () => {
  const first = takeCompleteSentences("Foaling season is in spring. Kiss");
  assert.deepEqual(first.sentences, ["Foaling season is in spring."]);
  assert.equal(first.rest, "Kiss");
  const second = takeCompleteSentences("Runs Saturday! More");
  assert.deepEqual(second.sentences, ["Runs Saturday!"]);
  assert.equal(second.rest, "More");
  const decimal = takeCompleteSentences("The purse is 3.5 million");
  assert.deepEqual(decimal.sentences, []);
  assert.equal(decimal.rest, "The purse is 3.5 million");
});

test("streamed reply assembly drops a leading json fence before markdown parse", () => {
  let assembled = "";
  for (const chunk of ["```json", "\n", "Watch the mare overnight.", "\n```"]) {
    assembled += chunk;
    const visible = stripAssistantReplyFences(assembled);
    assert.equal(visible.includes("```"), false);
    assert.equal(visible.includes("```json"), false);
  }
  assert.equal(stripAssistantReplyFences(assembled), "Watch the mare overnight.");
  assert.equal(parseAssistantMarkdown(assembled)[0]?.type, "p");
});

test("streaming buffer hides raw asterisks, pipes, and heading marks until the token closes", () => {
  assert.equal(bufferStreamingMarkdown("Hello *wor").includes("*"), false);
  assert.equal(bufferStreamingMarkdown("| Horse | Track |").includes("|"), false);
  assert.equal(bufferStreamingMarkdown("###").includes("#"), false);
  const visible = bufferStreamingMarkdown("Ready.\n| Horse | Track |\n| --- | --- |\n| Kiss | LA |");
  assert.equal(parseAssistantMarkdown(visible)[1]?.type, "table");
});
