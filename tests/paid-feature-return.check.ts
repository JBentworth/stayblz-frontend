import assert from "node:assert/strict";
import { test } from "node:test";
import { billingMethodsHref, billingReturnLabel, originReturnTo } from "../src/components/billing/billingReturn.ts";

test("originReturnTo keeps the page that asked for a card", () => {
  assert.equal(originReturnTo("/workspace/billing/bank"), "/workspace/billing/bank");
  assert.equal(originReturnTo("/workspace/billing/invoices/new"), "/workspace/billing/invoices/new");
  assert.equal(originReturnTo("/ai"), "/ai");
});

test("originReturnTo unwraps nested billing methods returnTo values", () => {
  const nested =
    "/billing/methods?returnTo=" +
    encodeURIComponent("/billing/methods?returnTo=" + encodeURIComponent("/workspace/billing/bank")) +
    "&feature=bank_link";
  assert.equal(originReturnTo(nested), "/workspace/billing/bank");
  assert.equal(originReturnTo("/billing/methods?returnTo=/workspace/billing/invoices/new&feature=sms"), "/workspace/billing/invoices/new");
  assert.equal(originReturnTo("/billing/methods"), null);
  assert.equal(originReturnTo("/billing/methods?feature=sms"), null);
});

test("originReturnTo rejects unsafe paths", () => {
  assert.equal(originReturnTo("https://evil.example/workspace"), null);
  assert.equal(originReturnTo("//evil.example"), null);
  assert.equal(originReturnTo("/\\evil"), null);
});

test("billingMethodsHref never nests /billing/methods inside returnTo", () => {
  const href = billingMethodsHref("/billing/methods?returnTo=/workspace/billing/bank&feature=bank_link", "bank_link", { add: true });
  const url = new URL(href, "https://stayblz-app.com");
  assert.equal(url.pathname, "/billing/methods");
  assert.equal(url.searchParams.get("returnTo"), "/workspace/billing/bank");
  assert.equal(url.searchParams.get("feature"), "bank_link");
  assert.equal(url.searchParams.get("add"), "1");
  assert.equal(url.searchParams.get("returnTo")?.includes("/billing/methods"), false);
});

test("billing return labels match Barn Office and sale routes", () => {
  assert.equal(billingReturnLabel("/workspace/billing/bank"), "Back to Barn Office");
  assert.equal(billingReturnLabel("/workspace/billing/invoices/new"), "Back to Barn Office");
  assert.equal(billingReturnLabel("/auction/catalog/built"), "Back to your sale");
  assert.equal(billingReturnLabel("/ai"), "Back");
  assert.equal(billingReturnLabel("/billing/methods?returnTo=/workspace/billing/bank"), "Back to Barn Office");
});
