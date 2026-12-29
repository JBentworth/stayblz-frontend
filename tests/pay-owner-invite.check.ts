import assert from "node:assert/strict";
import { test } from "node:test";
import { paidOwnerInvite, payBarnName, payHorseNames, unpaidOwnerInvite } from "../src/pages/payOwnerInvite.ts";

test("pay invite copy names this barn and this horse only", () => {
  assert.equal(payBarnName({ from: { name: "Bishop Racing LLC" }, stableName: "Bishop Racing" }), "Bishop Racing LLC");
  assert.equal(payBarnName({ from: null, stableName: "Bishop Racing" }), "Bishop Racing");
  assert.equal(payBarnName({}), "this barn");
  assert.deepEqual(payHorseNames({ lines: [{ horseName: "Thunder" }, { horseName: "Thunder" }, { horseName: "—" }, { horseName: null }] }), ["Thunder"]);
  assert.equal(unpaidOwnerInvite("Bishop Racing LLC"), "Keep receipts from Bishop Racing LLC in one place.");
  assert.equal(paidOwnerInvite("Bishop Racing LLC", ["Thunder"]), "Keep this receipt with Bishop Racing LLC, and follow Thunder's updates from this barn.");
  assert.equal(paidOwnerInvite("Bishop Racing LLC", ["Thunder", "Lucky"]), "Keep this receipt with Bishop Racing LLC, and follow your horses' updates from this barn.");
  assert.equal(paidOwnerInvite("Bishop Racing LLC", []), "Keep this receipt with Bishop Racing LLC, and follow this barn's updates.");
  for (const line of [
    unpaidOwnerInvite("Bishop Racing LLC"),
    paidOwnerInvite("Bishop Racing LLC", ["Thunder"]),
    paidOwnerInvite("Bishop Racing LLC", []),
  ]) {
    assert.doesNotMatch(line, /trainer|marketplace|directory|browse|other barn/i);
  }
});
