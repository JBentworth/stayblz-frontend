import assert from "node:assert/strict";
import { test } from "node:test";
import { paidOwnerInvite, unpaidOwnerInvite } from "../src/pages/payOwnerInvite.ts";

test("pay invite copy only offers a free account", () => {
  assert.equal(unpaidOwnerInvite(), "A free Stayblz account is optional.");
  assert.equal(paidOwnerInvite(), "You can create a free Stayblz account if you want one.");
  for (const line of [unpaidOwnerInvite(), paidOwnerInvite()]) {
    assert.doesNotMatch(line, /receipt|horse|update|follow|trainer|marketplace|directory|browse|barn/i);
  }
});
