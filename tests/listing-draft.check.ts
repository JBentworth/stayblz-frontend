import assert from "node:assert/strict";
import { test } from "node:test";
import { parseResult } from "../src/ai/contract.ts";
import { listingDraftBody, listingDraftError, listingDraftText, LISTING_DRAFT_TIMEOUT_MS } from "../src/ai/listingDraft.ts";

test("listing drafts wait 60 seconds and send only known horse facts", () => {
  assert.equal(LISTING_DRAFT_TIMEOUT_MS, 60_000);
  assert.deepEqual(listingDraftBody({ horse: " Sample Mare ", sire: " Into Mischief ", dam: "", kind: "listing" }), {
    horse: "Sample Mare",
    sire: "Into Mischief",
    dam: "",
    kind: "listing",
  });
  assert.deepEqual(
    listingDraftBody({ horse: "Sample Mare", sire: "Into Mischief", dam: "Leslie's Lady", horseId: "horse-1", kind: "syndicate" }),
    {
      horse: "Sample Mare",
      sire: "Into Mischief",
      dam: "Leslie's Lady",
      horseId: "horse-1",
      kind: "syndicate",
    },
  );
});

test("a listing draft uses the server text and never invents a missing draft", () => {
  const result = parseResult({ body: "Sample Mare is a Thoroughbred by Into Mischief.", highlights: ["Unraced"] });
  assert.ok(result);
  assert.equal(listingDraftText(result, 2000), "Sample Mare is a Thoroughbred by Into Mischief.");
  assert.equal(listingDraftText(result, 12), "Sample Mare ");
  const empty = parseResult({ highlights: ["Unraced"] });
  assert.ok(empty);
  assert.equal(listingDraftText(empty, 2000), "");
});

test("a listing 404 for a missing horse is not treated as a missing workflow", () => {
  assert.equal(listingDraftError({ status: 404, code: "horse_not_found", message: "That horse was not found." }).message, "That horse was not found.");
  assert.equal(
    listingDraftError({ status: 404, code: "route_not_found", message: "Route not found." }).message,
    "This Stayblz AI workflow isn't on this server yet. Nothing was generated.",
  );
});
