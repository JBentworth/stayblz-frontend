import assert from "node:assert/strict";
import { test } from "node:test";
import { clientOwesNote, horsesForPicker, horsesOnClientPage, usualDueHint, usualDueOn, usualTermsDays } from "../src/components/billing/stable/invoiceClient.ts";

test("usual terms default to 15 days and name the due date", () => {
  assert.equal(usualTermsDays(undefined), 15);
  assert.equal(usualTermsDays(10), 10);
  const due = usualDueOn(15, Date.parse("2026-12-29T18:00:00Z"));
  assert.equal(due, "2027-01-13");
  assert.match(usualDueHint(15, "", Date.parse("2026-12-29T18:00:00Z")), /due Jan 13, 2027 \(15 days\)/);
  assert.equal(usualDueHint(15, "2027-01-20"), "Due Jan 20, 2027.");
});

test("owed note stays quiet at zero and names the balance otherwise", () => {
  assert.equal(clientOwesNote("Saul Mendoza", 0), "");
  assert.equal(clientOwesNote("Saul Mendoza", 184000), "Saul Mendoza still owes $1,840.00.");
});

test("horse picker puts the client's horses first", () => {
  const horses = [
    { id: "h3", name: "Red Canyon", owners: [], billedBps: 0 },
    { id: "h1", name: "Golden Gate", owners: [{ clientId: "c1", name: "Saul", shareBps: 10000 }], billedBps: 10000 },
    { id: "h2", name: "Night Train", owners: [], billedBps: 0 },
  ];
  assert.deepEqual(
    horsesForPicker(horses, "c1", [{ horseId: "h2", name: "Night Train" }]).map((h) => h.id),
    ["h1", "h2", "h3"],
  );
});

test("client page horses include billed horses even when ownership is empty", () => {
  const rows = horsesOnClientPage([], [
    { lines: [{ horseId: "h1", horseName: "Golden Gate" } as never, { horseId: "h3", horseName: "Red Canyon" } as never] },
  ]);
  assert.deepEqual(
    rows.map((h) => h.name),
    ["Golden Gate", "Red Canyon"],
  );
  assert.equal(rows[0].shareBps, null);
  assert.equal(rows[0].billed, true);
});
