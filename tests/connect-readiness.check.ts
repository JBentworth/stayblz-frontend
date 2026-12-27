import assert from "node:assert/strict";
import { test } from "node:test";
import { connectReadiness, payoutsReady } from "../src/components/billing/stable/connectReadiness.ts";
import type { Merchant } from "../src/components/billing/stable/stableBillingApi.ts";

const stripe = { provider: "stripe", label: "Stripe" };

function merchant(over: Partial<Merchant> = {}): Merchant {
  return {
    stable_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    status: "active",
    charges_enabled: true,
    payouts_enabled: true,
    legal_name: "Supreme Q Racing LLC",
    business_type: "company",
    email: "office@supreme.test",
    phone: "",
    statement_name: "SUPREME Q",
    payout: { bankName: "Barn Bank", last4: "6789" },
    invoice_prefix: "SQ",
    next_number: 8,
    terms_days: 15,
    default_memo: "",
    accept_card: true,
    accept_bank: true,
    test: false,
    ...over,
  };
}

test("no merchant is Not connected and asks the owner to connect Stripe", () => {
  const status = connectReadiness(null, { processor: stripe });
  assert.equal(status.kind, "not_connected");
  assert.equal(status.badge, "Not connected");
  assert.equal(status.action, "Connect Stripe");
  assert.equal(payoutsReady(null), false);
});

test("active charges and payouts are Connected and payouts enabled", () => {
  const status = connectReadiness(merchant(), { processor: stripe });
  assert.equal(status.kind, "ready");
  assert.equal(status.badge, "Connected & payouts enabled");
  assert.equal(status.action, null);
  assert.match(status.detail, /payouts to the barn bank are enabled/i);
  assert.equal(payoutsReady(merchant()), true);
});

test("pending verification, paused payouts, and redo-setup stay incomplete", () => {
  const pending = connectReadiness(merchant({ status: "pending", charges_enabled: false, payouts_enabled: false, requirements: ["Add a bank account"] }), { processor: stripe });
  assert.equal(pending.kind, "pending");
  assert.equal(pending.badge, "Setup incomplete or pending verification");
  assert.equal(pending.action, "Finish onboarding");
  assert.deepEqual(pending.requirements, ["Add a bank account"]);

  const payoutsOff = connectReadiness(merchant({ payouts_enabled: false }), { processor: stripe });
  assert.equal(payoutsOff.kind, "pending");
  assert.match(payoutsOff.detail, /Payouts to the barn bank aren't enabled yet/);
  assert.equal(payoutsReady(merchant({ payouts_enabled: false })), false);

  const redo = connectReadiness(merchant(), { processor: stripe, needsNewSetup: true });
  assert.equal(redo.kind, "pending");
  assert.match(redo.detail, /finish setup again/);
});
