import assert from "node:assert/strict";
import test from "node:test";
import { invoiceIsOverdue, invoiceOverdueCents } from "../src/components/billing/billingApi.ts";

const open = (dueOn: string, due = 361969) =>
  ({ status: "open" as const, dueOn, due, inFlight: false, paid: 0, refunded: 0, total: due });

test("an invoice due today in Mountain Time is still Due, even after UTC has rolled to the next day", () => {
  // 5:26 PM Mountain on Dec 29, 2026 is already Dec 30 UTC. The live client page used that UTC day.
  assert.equal(invoiceIsOverdue(open("2026-12-29"), "2026-12-29"), false);
  assert.equal(invoiceIsOverdue(open("2026-12-28"), "2026-12-29"), true);
  assert.equal(invoiceOverdueCents([open("2026-12-29"), open("2026-12-28", 1000)], "2026-12-29"), 1000);
});

test("drafts and paid invoices are never overdue", () => {
  assert.equal(invoiceIsOverdue({ status: "draft", dueOn: "2026-12-01" }, "2026-12-29"), false);
  assert.equal(invoiceIsOverdue({ status: "paid", dueOn: "2026-12-01" }, "2026-12-29"), false);
});
