import assert from "node:assert/strict";
import test from "node:test";
import { isWalkthroughAsk, pageOverviewForPath } from "../src/ai/assistantPrompts.ts";

test("Anna how-to asks stay a local Barn Office guide", () => {
  assert.equal(isWalkthroughAsk("How do I send a pay link?"), false);
  assert.equal(isWalkthroughAsk("How do I send an invoice?"), false);
  assert.equal(isWalkthroughAsk("How do I use this page?"), true);
  assert.match(pageOverviewForPath("/workspace/billing/invoices/new", true), /invoices/i);
});
