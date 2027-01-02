import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bufferStreamingMarkdown, parseAssistantInline, parseAssistantMarkdown, replyAsksRetry, stripAssistantReplyFences } from "../src/ai/assistantMarkdown.tsx";
import { chipsForRoute, parseAssistantChoices, parseAssistantTurn, parseCreatedReminder, parseProactive, parseReminderList, reminderKindLabel } from "../src/ai/assistantParse.ts";
import { ASSISTANT_IMAGE_MAX_SIDE, ASSISTANT_IMAGE_QUALITY } from "../src/ai/assistantAttach.ts";
import { threadTitleFromLines } from "../src/ai/assistantThreads.ts";
import { formatReminderDue, parseReminderPhrase } from "../src/ai/reminderWhen.ts";
import { entityIdsFromLocation, isWalkthroughAsk, pageContextFromDocument, pageHeadingFromDocument, pageOverviewForPath, promptsForPath, visibleRaceFacts } from "../src/ai/assistantPrompts.ts";
import { welcomePrompts } from "../src/ai/assistantWelcome.ts";
import * as assistantWelcome from "../src/ai/assistantWelcome.ts";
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
  assert.deepEqual(turn.chips, []);
  assert.deepEqual(turn.choices, []);
});

test("assistant chat reads barn choice pills", () => {
  const turn = parseAssistantTurn({
    reply: "Which barn should I use?",
    choices: [
      { label: "Supreme Q Racing", prompt: "Add the horse to Supreme Q Racing", barnId: "barn-1" },
      { label: "LG Racing", prompt: "Add the horse to LG Racing", barnId: "barn-2" },
    ],
  });
  assert.equal(turn?.choices.length, 2);
  assert.equal(turn?.choices[0]?.prompt, "Add the horse to Supreme Q Racing");
  assert.equal(turn?.choices[1]?.barnId, "barn-2");
  assert.deepEqual(parseAssistantChoices(["North Barn"]), [{ label: "North Barn", prompt: "North Barn", barnId: null }]);
});

test("assistant chat keeps labeled chips and drops unsafe ones", () => {
  const turn = parseAssistantTurn({
    reply: "Invoices are ready.",
    chips: [
      { label: "Open invoices", navigateTo: "/workspace/billing/invoices", highlight: "invoices" },
      { label: "Bad", navigateTo: "https://evil.example/phish" },
    ],
  });
  assert.equal(turn?.chips.length, 1);
  assert.equal(turn?.chips[0]?.label, "Open invoices");
  assert.deepEqual(
    chipsForRoute(turn?.chips ?? [], "/workspace/billing/invoices").map((chip) => chip.label),
    [],
  );
  assert.deepEqual(
    chipsForRoute(turn?.chips ?? [], "/dashboard").map((chip) => chip.label),
    ["Open invoices"],
  );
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

test("reminders list reads backend rows, due times, and migrationPending", () => {
  const listed = parseReminderList({
    reminders: [
      { id: "r1", title: "Call the farrier", dueAt: "2026-12-26T19:00:00.000Z", status: "open", actionRoute: "/horses" },
      { id: "r2", title: "Done already", dueAt: "2026-12-26T16:00:00.000Z", status: "completed" },
    ],
    migrationPending: false,
  });
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0]?.dueAt, "2026-12-26T19:00:00.000Z");
  assert.equal(listed.items[0]?.path, "/horses");
  assert.equal(listed.items[0]?.status, "due");
  assert.equal(parseReminderList({ reminders: [], migrationPending: true }).migrationPending, true);
  assert.equal(formatReminderDue("2026-12-26T19:00:00.000Z"), "Sat, Dec 26 · 12:00 PM MT");
});

test("reminder titles parse tomorrow at noon and today at 3pm", () => {
  const now = Date.parse("2026-12-25T18:00:00.000Z");
  assert.equal(parseReminderPhrase("Call the farrier tomorrow at noon", now), "2026-12-26T19:00:00.000Z");
  assert.equal(parseReminderPhrase("Check the invoice today at 3pm", now), "2026-12-25T22:00:00.000Z");
  assert.equal(parseReminderPhrase("Call the farrier", now), null);
});

test("assistant markdown reads lists, bold, italic, and inline code", () => {
  const blocks = parseAssistantMarkdown("Plan:\n\n- **Bill** Ada\n- Collect *late* fees\n\nUse `invoices`.");
  assert.equal(blocks[0]?.type, "p");
  assert.equal(blocks[1]?.type, "ul");
  assert.equal(blocks[1] && blocks[1].type === "ul" ? blocks[1].items.length : 0, 2);
  assert.equal(blocks[2]?.type, "p");
});

test("assistant markdown reads h2 and h3 headings", () => {
  const blocks = parseAssistantMarkdown("## Race day\n\nBring water.\n\n### Checklist\n\n- Hay\n- Tack");
  assert.equal(blocks[0]?.type, "h2");
  assert.equal(blocks[1]?.type, "p");
  assert.equal(blocks[2]?.type, "h3");
  assert.equal(blocks[3]?.type, "ul");
});

test("assistant markdown reads GFM tables", () => {
  const blocks = parseAssistantMarkdown("| Horse | Track |\n| --- | --- |\n| Kiss n rose | Los Alamitos |\n| Example | Santa Anita |");
  assert.equal(blocks[0]?.type, "table");
  if (blocks[0]?.type !== "table") return;
  assert.equal(blocks[0].headers.length, 2);
  assert.equal(blocks[0].rows.length, 2);
  assert.equal(blocks[0].headers[0]?.[0]?.type === "text" ? blocks[0].headers[0][0].text : "", "Horse");
  assert.equal(blocks[0].rows[0]?.[1]?.[0]?.type === "text" ? blocks[0].rows[0][1][0].text : "", "Los Alamitos");
});

test("assistant markdown reads a 3-column Claim vs 2YO table", () => {
  const blocks = parseAssistantMarkdown("| Option | Pros | Cons |\n| --- | --- | --- |\n| Claim | Immediate racing income | Claiming price risk |\n| 2YO | Upside if sound | Longer wait |");
  assert.equal(blocks[0]?.type, "table");
  if (blocks[0]?.type !== "table") return;
  assert.equal(blocks[0].headers.length, 3);
  assert.equal(blocks[0].rows.length, 2);
  assert.equal(blocks[0].headers[2]?.[0]?.type === "text" ? blocks[0].headers[2][0].text : "", "Cons");
});

test("assistant markdown strips wrapping json fences and partial stream fence tokens", () => {
  assert.equal(stripAssistantReplyFences("```json"), "");
  assert.equal(stripAssistantReplyFences("```"), "");
  assert.equal(stripAssistantReplyFences("``"), "");
  assert.equal(stripAssistantReplyFences("`"), "");
  assert.equal(stripAssistantReplyFences("```json\nClaiming keeps the horse racing now.\n```"), "Claiming keeps the horse racing now.");
  const wrapped = parseAssistantMarkdown("```json\n## Claim vs 2YO\n\nCompare both paths.\n```");
  assert.equal(wrapped[0]?.type, "h2");
  assert.equal(wrapped[1]?.type, "p");
  assert.equal(parseAssistantMarkdown("```json").length, 0);
  const inline = parseAssistantMarkdown("Use `invoices`.");
  assert.equal(inline[0]?.type, "p");
});

test("assistant markdown reads --- *** and ___ as horizontal rules", () => {
  const dashes = parseAssistantMarkdown("Claim now.\n\n---\n\nWait for a 2YO.");
  assert.equal(dashes[0]?.type, "p");
  assert.equal(dashes[1]?.type, "hr");
  assert.equal(dashes[2]?.type, "p");
  assert.equal(parseAssistantMarkdown("***")[0]?.type, "hr");
  assert.equal(parseAssistantMarkdown("___")[0]?.type, "hr");
  const table = parseAssistantMarkdown("| Option | Pros |\n| --- | --- |\n| Claim | Income |");
  assert.equal(table[0]?.type, "table");
});

test("assistant table CSS fits the panel with wrapping and keeps scroll for very wide tables", () => {
  const css = readFileSync(new URL("../src/ai/orb.css", import.meta.url), "utf8");
  assert.match(css, /\.ai-orb-md-table \{[^}]*overflow-x:\s*hidden/);
  assert.match(css, /\.ai-orb-md-table \{[^}]*max-width:\s*100%/);
  assert.match(css, /\.ai-orb-md-table\.is-wide \{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.ai-orb-md table \{[^}]*table-layout:\s*fixed/);
  assert.match(css, /\.ai-orb-md table \{[^}]*width:\s*100%/);
  assert.match(css, /\.ai-orb-md th,\s*\.ai-orb-md td \{[^}]*overflow-wrap:\s*anywhere/);
});

test("streaming markdown hides incomplete tokens, table rows, and heading marks", () => {
  assert.equal(bufferStreamingMarkdown("Watch the mare *over"), "Watch the mare ");
  assert.equal(bufferStreamingMarkdown("Watch the mare *overnight*"), "Watch the mare *overnight*");
  assert.equal(bufferStreamingMarkdown("###"), "");
  assert.equal(bufferStreamingMarkdown("### Claim"), "");
  assert.equal(bufferStreamingMarkdown("### Claim\n"), "### Claim");
  assert.equal(bufferStreamingMarkdown("| Option | Pros |"), "");
  assert.equal(bufferStreamingMarkdown("| Option | Pros |\n| --- | --- |\n| Claim | Income"), "| Option | Pros |\n| --- | --- |");
  assert.match(bufferStreamingMarkdown("Compare both.\n| Option | Pros |\n| --- | --- |\n| Claim | Income |"), /Claim/);
  const italic = parseAssistantInline("*(Note: bring the foaling kit.)*");
  assert.equal(italic[0]?.type, "italic");
});

test("retry copy on a finished reply asks for a visible Retry", () => {
  assert.equal(replyAsksRetry("I couldn't reach the AI service just now. Tap Retry."), true);
  assert.equal(replyAsksRetry("Stayblz AI took too long. Please tap Retry."), true);
  assert.equal(replyAsksRetry("Stayblz AI couldn't finish that. Please tap Retry."), true);
  assert.equal(replyAsksRetry("The farrier comes Friday."), false);
});

test("route chips stay specific to Barn Office and nominations", () => {
  assert.ok(promptsForPath("/workspace/billing", true).includes("Who owes me money?"));
  assert.ok(promptsForPath("/nominations", false).some((item) => /nomination/i.test(item)));
  assert.ok(promptsForPath("/dashboard", false).includes("What needs my attention today?"));
  assert.ok(promptsForPath("/dashboard", false, true).includes("Which horses in this barn are entered today?"));
});

test("walkthrough asks get a built-in page overview", () => {
  assert.equal(isWalkthroughAsk("Show me how this page works"), true);
  assert.equal(isWalkthroughAsk("How do I use this Barn Office page?"), true);
  assert.equal(isWalkthroughAsk("Who owes me money?"), false);
  assert.equal(isWalkthroughAsk("How do I send an invoice?"), false);
  assert.match(pageOverviewForPath("/dashboard", false), /dashboard/i);
  assert.match(pageOverviewForPath("/workspace/billing", true), /who owes money/);
  assert.match(pageOverviewForPath("/workspace/billing/bank", true), /Expenses & profit/);
  assert.match(pageOverviewForPath("/workspace/billing/bank", true), /Payouts/);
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
  assert.match(context.today, /2027/);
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

test("created reminders parse wrapped and top-level POST bodies", () => {
  const wrapped = parseCreatedReminder({
    reminder: { id: "custom-1", title: "Call the farrier", dueAt: "2026-12-26T19:00:00.000Z", status: "open" },
    migrationPending: false,
  });
  assert.equal(wrapped?.id, "custom-1");
  assert.equal(wrapped?.dueAt, "2026-12-26T19:00:00.000Z");
  const top = parseCreatedReminder({ id: "custom-2", title: "Check water", dueAt: "2026-12-26T19:00:00.000Z", status: "due" });
  assert.equal(top?.id, "custom-2");
  assert.equal(top?.title, "Check water");
});

test("assistant photo prep stays near 1280px JPEG quality 0.82", () => {
  assert.equal(ASSISTANT_IMAGE_MAX_SIDE, 1280);
  assert.equal(ASSISTANT_IMAGE_QUALITY, 0.82);
  assert.equal(threadTitleFromLines([{ role: "user", text: "Call the farrier tomorrow at noon please" }]).startsWith("Call the farrier"), true);
});

test("welcome starters include a Barn Office Anna prompt", () => {
  assert.deepEqual(welcomePrompts(false), [
    "Show me how this page works",
    "Pull up today's race cards",
    "Remind me Friday to send a nomination payment",
  ]);
  assert.ok(welcomePrompts(true).includes("Ask Anna to check unpaid invoices"));
});

test("Stayblz AI welcome stays inside the sheet and does not export a proactive bubble", () => {
  assert.equal("WELCOME_BUBBLE" in assistantWelcome, false);
  assert.equal(Object.values(assistantWelcome).some((value) => value === "New here? Tap the orb to see what Stayblz AI can do."), false);
});
