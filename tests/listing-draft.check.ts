import assert from "node:assert/strict";
import { test } from "node:test";
import { parseResult } from "../src/ai/contract.ts";
import {
  listingDraftBody,
  listingDraftError,
  listingDraftFromPayload,
  listingDraftText,
  listingDraftTimedOut,
  LISTING_DRAFT_TIMEOUT_COPY,
  LISTING_DRAFT_TIMEOUT_MS,
} from "../src/ai/listingDraft.ts";

test("listing drafts wait 35 seconds and send the form facts the writer needs", () => {
  assert.equal(LISTING_DRAFT_TIMEOUT_MS, 35_000);
  assert.deepEqual(listingDraftBody({ horse: " Sample Mare ", sire: " Into Mischief ", dam: "", kind: "listing" }), {
    horse: "Sample Mare",
    name: "Sample Mare",
    sire: "Into Mischief",
    dam: "",
    kind: "listing",
  });
  assert.deepEqual(
    listingDraftBody({ horse: "Sample Mare", sire: "Into Mischief", dam: "Leslie's Lady", horseId: "horse-1", kind: "syndicate" }),
    {
      horse: "Sample Mare",
      name: "Sample Mare",
      sire: "Into Mischief",
      dam: "Leslie's Lady",
      horseId: "horse-1",
      kind: "syndicate",
    },
  );
  assert.deepEqual(
    listingDraftBody({
      horse: "Bold Horizon",
      kind: "listing",
      breed: "thoroughbred",
      gender: "gelding",
      color: "bay",
      age: "5",
      price: "18,000",
      location: "Lehi, Utah",
      type: "racehorse",
      discipline: "flat-racing",
    }),
    {
      horse: "Bold Horizon",
      name: "Bold Horizon",
      sire: "",
      dam: "",
      kind: "listing",
      breed: "thoroughbred",
      sex: "gelding",
      gender: "gelding",
      color: "bay",
      age: "5",
      price: "18,000",
      location: "Lehi, Utah",
      category: "racehorse",
      type: "racehorse",
      discipline: "flat-racing",
    },
  );
});

test("a listing draft uses the server text and never invents a missing draft", () => {
  const result = parseResult({ body: "Sample Mare is a Thoroughbred by Into Mischief." });
  assert.ok(result);
  assert.equal(listingDraftText(result, 2000), "Sample Mare is a Thoroughbred by Into Mischief.");
  assert.equal(listingDraftText(result, 12), "Sample Mare ");
  const empty = parseResult({ highlights: ["Unraced"] });
  assert.ok(empty);
  assert.equal(listingDraftText(empty, 2000), "");
});

test("a listing draft fills the full description and ignores a short headline or title", () => {
  const description = [
    "Go Marfa Go is a Wyoming-bred runner with a steady work pattern.",
    "He has trained forwardly and is offered as a race prospect.",
  ].join("\n\n");
  assert.equal(
    listingDraftFromPayload(
      {
        title: "Go Marfa Go (Wyoming Bred)",
        headline: "Go Marfa Go (Wyoming Bred)",
        summary: "Go Marfa Go (Wyoming Bred)",
        description,
      },
      2000,
    ),
    description,
  );
  assert.equal(
    listingDraftFromPayload(
      {
        title: "Go Marfa Go (Wyoming Bred)",
        body: description,
      },
      2000,
    ),
    description,
  );
  assert.equal(listingDraftFromPayload({ draft: description }, 2000), description);
  assert.equal(
    listingDraftFromPayload({ title: "Go Marfa Go (Wyoming Bred)", headline: "Go Marfa Go (Wyoming Bred)" }, 2000),
    "",
  );
  assert.equal(
    listingDraftFromPayload({ description: ["First paragraph stays.", "Second paragraph stays."] }, 2000),
    "First paragraph stays.\n\nSecond paragraph stays.",
  );
});

test("a listing timeout or abort is reported so the button can recover", () => {
  assert.equal(listingDraftTimedOut({ code: "timeout" }), true);
  assert.equal(listingDraftError({ code: "timeout", message: "Stayblz is taking too long to answer. Please try again in a moment." }).message, LISTING_DRAFT_TIMEOUT_COPY);
  assert.equal(listingDraftError(new DOMException("Aborted", "AbortError")).message, LISTING_DRAFT_TIMEOUT_COPY);
});

test("a listing 404 for a missing horse is not treated as a missing workflow", () => {
  assert.equal(listingDraftError({ status: 404, code: "horse_not_found", message: "That horse was not found." }).message, "That horse was not found.");
  assert.equal(
    listingDraftError({ status: 404, code: "route_not_found", message: "Route not found." }).message,
    "This Stayblz AI workflow isn't on this server yet. Nothing was generated.",
  );
});
