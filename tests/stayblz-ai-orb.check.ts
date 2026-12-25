import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAssistantTurn, parseProactive, reminderKindLabel } from "../src/ai/assistantParse.ts";
import { entityIdsFromLocation, isWalkthroughAsk, pageContextFromDocument, pageHeadingFromDocument, pageOverviewForPath, promptsForPath, visibleRaceFacts } from "../src/ai/assistantPrompts.ts";
import { welcomePrompts } from "../src/ai/assistantWelcome.ts";
import { orbViewportFit } from "../src/ai/orbViewport.ts";

test("assistant chat reads reply, confirm card, and walkthrough fields", () => {
  const turn = parseAssistantTurn({
    threadId: "t1",
    reply: "Open invoices and confirm before anything is sent.",
    pendingAction: { id: "a1", title: "Send reminders", summary: "Ada owes $500.", confirmLabel: "Send reminders", amountCents: 50000 },
    navigateTo: "/workspace/billing/invoices",
    highlight: "invoices",
    speaker: "Anna",
  });
  assert.ok(turn);
  assert.equal(turn.reply.startsWith("Open invoices"), true);
  assert.equal(turn.pendingAction?.id, "a1");
  assert.equal(turn.pendingAction?.source, "assistant");
  assert.equal(turn.navigateTo, "/workspace/billing/invoices");
  assert.equal(turn.highlight, "invoices");
});

test("unsafe navigate targets are dropped", () => {
  const turn = parseAssistantTurn({ reply: "Stay here.", navigateTo: "https://evil.example/phish" });
  assert.equal(turn?.navigateTo, null);
});

test("proactive reminders keep due items and drop completed ones", () => {
  const items = parseProactive({
    items: [
      { id: "r1", kind: "bill_owner", title: "Bill an owner", status: "due", path: "/workspace/billing/charges" },
      { id: "r2", kind: "nomination", title: "Send nomination payment", status: "done" },
      { id: "r3", type: "collect", title: "Collect overdue payment" },
    ],
  });
  assert.equal(items.length, 2);
  assert.equal(items[0]?.kind, "bill_owner");
  assert.equal(items[1]?.kind, "collect_payment");
  assert.equal(reminderKindLabel("nomination"), "Nomination payment");
});

test("route chips stay specific to Barn Office and nominations", () => {
  assert.ok(promptsForPath("/workspace/billing", true).includes("Who owes me money?"));
  assert.ok(promptsForPath("/nominations", false).some((item) => /nomination/i.test(item)));
  assert.ok(promptsForPath("/dashboard", false).includes("What needs my attention today?"));
});

test("walkthrough asks get a built-in page overview", () => {
  assert.equal(isWalkthroughAsk("Show me how this page works"), true);
  assert.equal(isWalkthroughAsk("How do I use this Barn Office page?"), true);
  assert.equal(isWalkthroughAsk("Who owes me money?"), false);
  assert.match(pageOverviewForPath("/dashboard", false), /dashboard/i);
  assert.match(pageOverviewForPath("/workspace/billing", true), /Day rates/);
});

test("page context includes Mountain Time today and visible race lines", () => {
  const facts = visibleRaceFacts({
    querySelectorAll: () =>
      [
        { textContent: "Tiz The Law S. Stakes" },
        { textContent: "Belmont Park · Sat, Dec 26 · 10:10 AM MST · 6f · 8 runners" },
        { textContent: "Kiss n rose  Los Alamitos · Race 9 · Sat, Dec 26 · 10:13 PM MST" },
      ] as unknown as NodeListOf<Element>,
  } as unknown as ParentNode);
  assert.match(facts, /Sat, Dec 26/);
  assert.match(facts, /Kiss n rose/);
  assert.doesNotMatch(facts, /Dec 25/);
  const context = pageContextFromDocument("/dashboard", "");
  assert.equal(context.timeZone, "America/Denver");
  assert.match(context.today, /2026/);
  assert.match(context.today, /MST|MDT/);
});

test("page context reads horse and stallion ids from the URL", () => {
  assert.deepEqual(entityIdsFromLocation("/community/horses/horse-42", ""), {
    horseId: "horse-42",
    stallionId: "",
    entityId: "horse-42",
    entityKind: "horse",
  });
  assert.equal(entityIdsFromLocation("/h/gallops%7Cclassic%20legacy", "").horseId, "gallops|classic legacy");
  assert.equal(entityIdsFromLocation("/inventory/inv-9", "").horseId, "inv-9");
  assert.equal(entityIdsFromLocation("/stallions/sire-7", "").stallionId, "sire-7");
  assert.equal(entityIdsFromLocation("/stallions/manage/sire-7", "").stallionId, "sire-7");
  assert.equal(entityIdsFromLocation("/stallions/thoroughbreds", "").stallionId, "");
  assert.equal(entityIdsFromLocation("/dashboard", "?horseId=from-query").horseId, "from-query");
  const heading = pageHeadingFromDocument({
    querySelector: (selector: string) => (selector === "h1" ? { textContent: "  Classic Legacy  " } : null),
  } as unknown as ParentNode);
  assert.equal(heading, "Classic Legacy");
});

test("keyboard visualViewport lifts the assistant sheet above the keys", () => {
  const closed = orbViewportFit({ innerHeight: 844, visualHeight: 844, visualOffsetTop: 0 });
  assert.equal(closed.keyboardOpen, false);
  const open = orbViewportFit({ innerHeight: 844, visualHeight: 420, visualOffsetTop: 0, accessory: 56 });
  assert.equal(open.keyboardOpen, true);
  assert.equal(open.bottom, 480);
  assert.equal(open.height, 364);
});

test("welcome starters include a Barn Office Anna prompt", () => {
  assert.deepEqual(welcomePrompts(false), [
    "Show me how this page works",
    "Pull up today's race cards",
    "Remind me Friday to send a nomination payment",
  ]);
  assert.ok(welcomePrompts(true).includes("Ask Anna to check unpaid invoices"));
});
