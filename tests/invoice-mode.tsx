import React from "react";
import ReactDOM from "react-dom/client";
import InvoiceView from "../src/components/billing/InvoiceView";
import type { Invoice } from "../src/components/billing/billingApi";
import "../src/styles.css";
import "../src/components/billing/billing.css";

const params = new URLSearchParams(location.search);
const live = params.get("mode") === "live";
const theme = params.get("theme") === "light" ? "light" : "dark";
document.documentElement.setAttribute("data-theme", theme);

const invoice: Invoice = {
  id: "i1111111-1111-4111-8111-111111111111",
  number: "BR-0007",
  issuer: "stable",
  kind: "stable",
  status: "paid",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Bishop Racing",
  accountId: null,
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "555-0100" },
  billTo: { name: "Joe Jones", company: "Jones Bloodstock", email: "joe@example.test", line1: "1 Main Street", city: "Lehi", region: "UT", postal: "84043" },
  currency: "usd",
  subtotal: 20000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 20000,
  paid: 20000,
  refunded: 0,
  due: 0,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: null,
  issuedAt: "2026-11-30T12:00:00Z",
  paidAt: "2026-12-01T18:00:00Z",
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  test: !live,
  livemode: live,
  createdAt: "2026-11-30T12:00:00Z",
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 2, unit: 10000, shareBps: null, taxable: false, amount: 20000, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
  payments: [],
};

ReactDOM.createRoot(document.getElementById("root")!).render(
  <div style={{ padding: 12, background: "var(--gx-bg-solid, #111)", minHeight: "100vh" }}>
    <InvoiceView invoice={invoice} />
  </div>,
);
