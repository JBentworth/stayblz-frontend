/** Prompts Barn Copilot can answer from Stayblz barn records. A bare horse name is wrapped, never sent alone. */

export type CopilotHorse = {
  id: string;
  name: string;
  next?: string;
};

export type CopilotBill = {
  number: string;
  status: string;
  total: string;
};

export type CopilotDeadline = {
  horse: string;
  race: string;
  due: string;
};

export function looksLikeHorseName(text: string): boolean {
  const value = text.trim();
  if (value.length < 2 || value.length > 40) return false;
  if (/[?]/.test(value)) return false;
  if (/\b(who|what|when|where|why|how|which|invoice|bill|deadline|entry|entries)\b/i.test(value)) return false;
  return /^[\p{L}\p{N}][\p{L}\p{N} .'-]*$/u.test(value);
}

export function horseBriefPrompt(name: string): string {
  return `Using only Stayblz barn records, write a short brief for the horse named ${name.trim()}. If that horse is not in this barn, say so. Do not invent races, bills, or papers.`;
}

export function runnersPrompt(horses: CopilotHorse[]): string {
  if (!horses.length) return "Using only Stayblz barn records, say that no horses in this barn have a published entry right now.";
  const lines = horses.map((horse) => `${horse.name}${horse.next ? ` — ${horse.next}` : ""}`).join("; ");
  return `Using only Stayblz barn records, brief today's runners and entries for this barn: ${lines}. Do not pick a winner.`;
}

export function invoicesPrompt(bills: CopilotBill[]): string {
  if (!bills.length) return "Using only Stayblz billing records, say that this account has no barn invoices on file.";
  const lines = bills.map((bill) => `${bill.number || "Invoice"} ${bill.status} ${bill.total}`.trim()).join("; ");
  return `Using only Stayblz billing records, summarize these barn invoices: ${lines}. Do not invent amounts.`;
}

export function deadlinesPrompt(rows: CopilotDeadline[]): string {
  if (!rows.length) return "Using only Stayblz nomination records, say that this barn has no upcoming nomination deadlines.";
  const lines = rows.map((row) => `${row.horse}: ${row.race}${row.due ? ` due ${row.due}` : ""}`).join("; ");
  return `Using only Stayblz nomination records, summarize these upcoming deadlines: ${lines}.`;
}

export function followUpPrompt(text: string, context: string): string {
  const value = text.trim();
  if (looksLikeHorseName(value)) return horseBriefPrompt(value);
  return `Follow up on this barn note (${context}). Question: ${value}. Use only Stayblz records already in this barn. Do not invent facts.`;
}

export function copilotError(message: string): string {
  if (/ask a question about your barn or a horse/i.test(message)) {
    return "Pick a barn workflow or a horse in your barn. A short name alone is not enough for Stayblz AI.";
  }
  return message;
}
