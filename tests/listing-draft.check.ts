import assert from "node:assert/strict";
import { test } from "node:test";
import { parseResult } from "../src/ai/contract.ts";
import {
  foaledYearFromAge,
  listingCueNotes,
  listingDraftBody,
  listingDraftError,
  listingDraftFromPayload,
  listingDraftText,
  listingDraftTimedOut,
  LISTING_DRAFT_TIMEOUT_COPY,
  LISTING_DRAFT_TIMEOUT_MS,
} from "../src/ai/listingDraftRules.ts";

test("listing drafts wait 35 seconds and send every populated horse fact", () => {
  assert.equal(LISTING_DRAFT_TIMEOUT_MS, 35_000);
  assert.deepEqual(listingDraftBody({ horse: " Sample Mare ", sire: " Into Mischief ", dam: "", kind: "listing" }), {
    horse: "Sample Mare",
    name: "Sample Mare",
    horseName: "Sample Mare",
    sire: "Into Mischief",
    kind: "listing",
  });
  assert.deepEqual(
    listingDraftBody({ horse: "Sample Mare", sire: "Into Mischief", dam: "Leslie's Lady", horseId: "horse-1", kind: "syndicate" }),
    {
      horse: "Sample Mare",
      name: "Sample Mare",
      horseName: "Sample Mare",
      sire: "Into Mischief",
      dam: "Leslie's Lady",
      horseId: "horse-1",
      kind: "syndicate",
    },
  );
  assert.equal(foaledYearFromAge(8, 2026), 2018);
  assert.deepEqual(
    listingDraftBody({
      horse: "Go Marfa Go",
      kind: "listing",
      breed: "Thoroughbred",
      sex: "Gelding",
      gender: "gelding",
      age: 6,
      foaledYear: 2020,
      color: "Bay",
      type: "Racehorse (in training)",
      category: "Racehorse (in training)",
      discipline: "Flat racing",
      price: 25000,
      location: "Casper, WY",
      sire: "Into Mischief",
      dam: "Leslie's Lady",
      description: "Steady worker.",
      notes: "Steady worker.",
      height: "16.1 hh",
      heightIn: 65,
    }),
    {
      horse: "Go Marfa Go",
      name: "Go Marfa Go",
      horseName: "Go Marfa Go",
      kind: "listing",
      sire: "Into Mischief",
      dam: "Leslie's Lady",
      sex: "Gelding",
      gender: "gelding",
      breed: "Thoroughbred",
      color: "Bay",
      location: "Casper, WY",
      description: "Steady worker.",
      type: "Racehorse (in training)",
      category: "Racehorse (in training)",
      discipline: "Flat racing",
      notes: "Steady worker.",
      height: "16.1 hh",
      heightIn: 65,
      age: 6,
      foaledYear: 2020,
      year: 2020,
      price: 25000,
    },
  );
});

test("a Feed cue is trimmed and blank notes are omitted from the listing body", () => {
  assert.equal(listingCueNotes("  Morning gallop went well  "), "Morning gallop went well");
  assert.equal(listingCueNotes("   "), undefined);
  assert.equal(listingCueNotes(""), undefined);
  assert.equal(listingCueNotes(undefined), undefined);
  assert.deepEqual(
    listingDraftBody({
      horse: "Contrarian V",
      horseId: "horse-1",
      kind: "syndicate",
      breed: "Quarter Horse",
      status: "Racing",
      notes: listingCueNotes("  Morning gallop went well  "),
    }),
    {
      horse: "Contrarian V",
      name: "Contrarian V",
      horseName: "Contrarian V",
      horseId: "horse-1",
      kind: "syndicate",
      breed: "Quarter Horse",
      status: "Racing",
      notes: "Morning gallop went well",
    },
  );
  assert.equal(
    "notes" in
      listingDraftBody({
        horse: "Contrarian V",
        kind: "syndicate",
        notes: listingCueNotes("   "),
      }),
    false,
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
