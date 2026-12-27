/** Parse unified Stayblz AI assistant payloads. Unknown shapes stay unused rather than invented. */

export type AssistantPersona = "stayblz" | "anna";

export type AssistantPendingRecipient = string | { name: string; amountCents?: number };

export type AssistantPendingInvoice = {
  number?: string;
  clientName?: string;
  amountCents?: number;
};

export type AssistantPendingAction = {
  id: string;
  kind: string;
  title: string;
  summary: string;
  confirmLabel: string;
  amountCents?: number;
  feeCents?: number;
  recipients?: AssistantPendingRecipient[];
  invoices?: AssistantPendingInvoice[];
  source: "assistant" | "anna";
};

export type AssistantChip = {
  label: string;
  navigateTo: string;
  highlight: string | null;
};

export type AssistantChoice = {
  label: string;
  prompt: string;
  barnId: string | null;
};

export type AssistantTurn = {
  threadId: string | null;
  messageId: string | null;
  reply: string;
  pendingAction: AssistantPendingAction | null;
  suggestedPrompts: string[];
  navigateTo: string | null;
  highlight: string | null;
  speaker: string;
  chips: AssistantChip[];
  choices: AssistantChoice[];
};

export type ReminderList = {
  items: AssistantReminder[];
  migrationPending: boolean;
};

export type ReminderKind = "bill_owner" | "collect_payment" | "nomination" | "custom";

export type AssistantReminder = {
  id: string;
  kind: ReminderKind;
  title: string;
  body: string;
  dueAt: string | null;
  path: string | null;
  actionLabel: string;
  status: "due" | "snoozed" | "done";
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function pathOf(value: unknown): string | null {
  const raw = text(value);
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("://") || raw.includes("\\")) return null;
  return raw;
}

function parsePending(value: unknown, source: AssistantPendingAction["source"]): AssistantPendingAction | null {
  const row = record(value);
  if (!row) return null;
  const id = text(row.id);
  if (!id) return null;
  const recipients: AssistantPendingRecipient[] | undefined = Array.isArray(row.recipients)
    ? row.recipients.flatMap((item): AssistantPendingRecipient[] => {
        if (typeof item === "string" && item.trim()) return [item.trim()];
        const rec = record(item);
        const name = rec ? text(rec.name) : "";
        if (!name) return [];
        return [{ name, amountCents: num(rec?.amountCents) }];
      })
    : undefined;
  const invoices = Array.isArray(row.invoices)
    ? row.invoices.flatMap((item) => {
        const rec = record(item);
        if (!rec) return [];
        return [{ number: text(rec.number) || undefined, clientName: text(rec.clientName) || undefined, amountCents: num(rec.amountCents) }];
      })
    : undefined;
  return {
    id,
    kind: text(row.kind) || "write",
    title: text(row.title) || "Confirm this action",
    summary: text(row.summary) || "Nothing is saved until you confirm.",
    confirmLabel: text(row.confirmLabel) || "Confirm",
    amountCents: num(row.amountCents),
    feeCents: num(row.feeCents),
    recipients,
    invoices,
    source,
  };
}

export function parseAssistantChips(value: unknown): AssistantChip[] {
  if (!Array.isArray(value)) return [];
  const chips: AssistantChip[] = [];
  for (const item of value) {
    const row = record(item);
    if (!row) continue;
    const label = text(row.label) || text(row.title) || text(row.text);
    const navigateTo = pathOf(row.navigateTo ?? row.path ?? row.href);
    if (!label || !navigateTo) continue;
    chips.push({ label, navigateTo, highlight: text(row.highlight) || null });
  }
  return chips;
}

export function parseAssistantChoices(value: unknown): AssistantChoice[] {
  if (!Array.isArray(value)) return [];
  const choices: AssistantChoice[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      const label = item.trim();
      choices.push({ label, prompt: label, barnId: null });
      continue;
    }
    const row = record(item);
    if (!row) continue;
    const label = text(row.label) || text(row.title) || text(row.name) || text(row.text);
    const prompt = text(row.prompt) || text(row.message) || text(row.value) || label;
    if (!label || !prompt) continue;
    const barnId = text(row.barnId) || text(row.stableId) || null;
    choices.push({ label, prompt, barnId });
  }
  return choices;
}

export function chipsForRoute(chips: AssistantChip[], pathname: string): AssistantChip[] {
  const here = pathname.split("?")[0] || "/";
  return chips.filter((chip) => {
    const path = chip.navigateTo.split("?")[0] || chip.navigateTo;
    return path !== here;
  });
}

export function parseAssistantTurn(value: unknown, source: AssistantPendingAction["source"] = "assistant"): AssistantTurn | null {
  const root = record(value);
  if (!root) return null;
  const reply = text(root.reply) || text(root.message) || text(root.text) || text(root.summary);
  if (!reply && !root.pendingAction) return null;
  const prompts = Array.isArray(root.suggestedPrompts)
    ? root.suggestedPrompts.flatMap((item) => (typeof item === "string" && item.trim() ? [item.trim()] : []))
    : [];
  const facts = record(root.facts);
  const choices = parseAssistantChoices(root.choices ?? root.quickChoices ?? facts?.choices);
  return {
    threadId: text(root.threadId) || text(root.thread_id) || null,
    messageId: text(root.messageId) || text(root.turnId) || text(root.id) || null,
    reply: reply || "Review the card and confirm before anything is saved.",
    pendingAction: parsePending(root.pendingAction ?? root.pending, source),
    suggestedPrompts: prompts,
    navigateTo: pathOf(root.navigateTo ?? root.path),
    highlight: text(root.highlight) || null,
    speaker: text(root.speaker) || (source === "anna" ? "Anna" : "Stayblz AI"),
    chips: parseAssistantChips(root.chips),
    choices,
  };
}

function reminderKind(value: unknown): ReminderKind {
  const raw = text(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (raw === "bill_owner" || raw === "bill" || raw === "invoice") return "bill_owner";
  if (raw === "collect_payment" || raw === "collect" || raw === "overdue" || raw === "overdue_invoice") return "collect_payment";
  if (raw === "nomination" || raw === "nomination_deadline" || raw === "stakes") return "nomination";
  return "custom";
}

export function parseReminder(value: unknown): AssistantReminder | null {
  const root = record(value);
  const nested = record(root?.reminder) ?? record(root?.item) ?? record(root?.data);
  const row = nested && (text(nested.id) || text(nested.title) || text(nested.label)) ? nested : root;
  if (!row) return null;
  const id = text(row.id);
  const title = text(row.title) || text(row.label);
  if (!id || !title) return null;
  const statusRaw = text(row.status).toLowerCase();
  const status =
    statusRaw === "done" || statusRaw === "completed" || statusRaw === "dismissed" ? "done" : statusRaw === "snoozed" ? "snoozed" : "due";
  return {
    id,
    kind: reminderKind(row.kind ?? row.type ?? row.entityType ?? row.entity_type),
    title,
    body: text(row.body) || text(row.summary) || text(row.detail),
    dueAt: text(row.dueAt) || text(row.due_at) || text(row.dueOn) || null,
    path: pathOf(row.path ?? row.navigateTo ?? row.href ?? row.actionRoute ?? row.action_route),
    actionLabel: text(row.actionLabel) || text(row.action) || "Open",
    status,
  };
}

export function parseReminderList(value: unknown): ReminderList {
  const root = record(value);
  const list = Array.isArray(value)
    ? value
    : Array.isArray(root?.reminders)
      ? root.reminders
      : Array.isArray(root?.items)
        ? root.items
        : Array.isArray(root?.tasks)
          ? root.tasks
          : [];
  return {
    items: list.flatMap((item) => {
      const parsed = parseReminder(item);
      return parsed && parsed.status !== "done" ? [parsed] : [];
    }),
    migrationPending: root?.migrationPending === true,
  };
}

export function parseProactive(value: unknown): AssistantReminder[] {
  return parseReminderList(value).items;
}

/** POST /reminders may return `{ reminder }`, a top-level reminder, or a one-item list. */
export function parseCreatedReminder(value: unknown): AssistantReminder | null {
  const direct = parseReminder(value);
  if (direct) return direct;
  const listed = parseReminderList(value).items;
  return listed[0] ?? null;
}

export function reminderKindLabel(kind: ReminderKind): string {
  if (kind === "bill_owner") return "Bill an owner";
  if (kind === "collect_payment") return "Collect overdue payment";
  if (kind === "nomination") return "Nomination payment";
  return "Reminder";
}
