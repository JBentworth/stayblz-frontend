import assert from "node:assert/strict";
import { test } from "node:test";
import { OWNER_INVITE_LINE, OWNER_INVITE_LINK, paidOwnerInvite, unpaidOwnerInvite } from "../src/pages/payOwnerInvite.ts";

test("pay invite copy offers free race entries and results", () => {
  assert.equal(OWNER_INVITE_LINE, "Follow race entries and results free on Stayblz.");
  assert.equal(OWNER_INVITE_LINK, "Join free");
  assert.equal(unpaidOwnerInvite(), OWNER_INVITE_LINE);
  assert.equal(paidOwnerInvite(), OWNER_INVITE_LINE);
  for (const line of [unpaidOwnerInvite(), paidOwnerInvite(), OWNER_INVITE_LINK]) {
    assert.doesNotMatch(line, /receipt|horse update|trainer|marketplace|directory|browse|barn/i);
  }
});
