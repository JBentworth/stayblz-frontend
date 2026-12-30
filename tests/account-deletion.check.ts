import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteAccount, deleteAccountInApp, deleteAccountSections } from "../src/content/compliance.ts";
import { TERMS_VERSION, privacy, privacyForAccountDeletion, terms, termsForAccountDeletion } from "../src/content/legal.ts";
import { deletionErrorMessage, horseKeepReason, readDeletionPreview } from "../src/account/deletion.ts";

test("TERMS_VERSION stays 2026-12-03", () => {
  assert.equal(TERMS_VERSION, "2026-12-03");
});

test("flag off keeps the email deletion wording", () => {
  assert.equal(deleteAccountSections(false), deleteAccount);
  assert.match(deleteAccount[1].paragraphs[0], /does not currently offer a delete-account control/);
  assert.equal(termsForAccountDeletion(false), terms);
  assert.equal(privacyForAccountDeletion(false), privacy);
  assert.match(terms.find((section) => section.id === "enforcement")!.paragraphs[2], /email Stayblz LLC/);
});

test("flag on matches the signed-in deletion policy", () => {
  const page = deleteAccountSections(true);
  assert.equal(page, deleteAccountInApp);
  assert.match(page[1].paragraphs[0], /type DELETE/);
  assert.match(page[1].paragraphs[1], /no 30-day wait/);
  assert.match(page[2].paragraphs[0], /passkeys/);
  assert.match(page[3].paragraphs[0], /tax records/);
  const close = termsForAccountDeletion(true).find((section) => section.id === "enforcement")!.paragraphs[2];
  assert.match(close, /Account, then Delete account/);
  assert.doesNotMatch(close, /does not currently offer/);
  const choices = privacyForAccountDeletion(true).find((section) => section.id === "your-choices")!.paragraphs[1];
  assert.match(choices, /Account, then Delete account/);
});

test("preview reader and error copy cover the API contract", () => {
  const preview = readDeletionPreview({
    confirmPhrase: "DELETE",
    reauth: { password: true, recentSessionMinutes: 15 },
    subscriptions: [{ id: "s1", planId: "plus", status: "active" }],
    sharedStables: [{ id: "b1", name: "Shared Barn", successorRole: "manager" }],
    horsesKeptForOthers: [{ id: "h1", name: "Care Horse", reason: "in_care" }],
    blockers: [{ code: "payment_in_progress", message: "A payment is still going through." }],
  });
  assert.equal(preview?.confirmPhrase, "DELETE");
  assert.equal(preview?.horsesKeptForOthers[0].reason, "in_care");
  assert.equal(horseKeepReason("co_owner"), "has a co-owner");
  assert.match(deletionErrorMessage("reauth_required", ""), /15 minutes/);
  assert.match(deletionErrorMessage("schema_pending", ""), /Nothing was deleted/);
  assert.equal(readDeletionPreview(null), null);
});
