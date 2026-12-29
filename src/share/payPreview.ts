/**
 * Safe fields for a pay-link preview. The backend may send only barnName today.
 * amountDueCents, invoiceNumber, dueOn, status, and message are optional and
 * ignored when missing or malformed. Client name, email, and line items are
 * never copied. An absent message uses the default thank-you line. An empty
 * message hides that line.
 */

export const PAY_PREVIEW_MESSAGE_DEFAULT = "Thank you for your business.";
export const PAY_PREVIEW_MESSAGE_MAX = 80;

export type PayPreview = {
  barnName: string | null;
  amountDueCents: number | null;
  invoiceNumber: string | null;
  dueOn: string | null;
  status: string | null;
  /** Null hides the line. */
  message: string | null;
};

const EMPTY: PayPreview = {
  barnName: null,
  amountDueCents: null,
  invoiceNumber: null,
  dueOn: null,
  status: null,
  message: PAY_PREVIEW_MESSAGE_DEFAULT,
};

const STATUSES = new Set(["open", "paid", "void", "cancelled"]);

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.slice(0, max);
}

function cleanCents(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const cents = Math.round(value);
  if (cents < 0 || cents > 1_000_000_000_00) return null;
  return cents;
}

function cleanDueOn(value: unknown): string | null {
  const text = cleanText(value, 32);
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!iso) return null;
  const year = Number(iso[1]);
  const month = Number(iso[2]);
  const day = Number(iso[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;
  return `${iso[1]}-${iso[2]}-${iso[3]}`;
}

function cleanStatus(value: unknown): string | null {
  const text = cleanText(value, 24);
  if (!text) return null;
  const status = text.toLowerCase() === "canceled" ? "cancelled" : text.toLowerCase();
  return STATUSES.has(status) ? status : null;
}

function cleanMessage(body: Record<string, unknown>): string | null {
  if (!("message" in body) || body.message == null) return PAY_PREVIEW_MESSAGE_DEFAULT;
  if (typeof body.message !== "string") return PAY_PREVIEW_MESSAGE_DEFAULT;
  const text = body.message.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.slice(0, PAY_PREVIEW_MESSAGE_MAX);
}

function cleanInvoiceNumber(value: unknown): string | null {
  const text = cleanText(value, 24);
  if (!text) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,23}$/.test(text)) return null;
  return text;
}

/** Reads a preview payload. Unknown keys, including client and line items, are dropped. */
export function parsePayPreview(raw: unknown): PayPreview {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const body = raw as Record<string, unknown>;
  return {
    barnName: cleanText(body.barnName, 80),
    amountDueCents: cleanCents(body.amountDueCents),
    invoiceNumber: cleanInvoiceNumber(body.invoiceNumber),
    dueOn: cleanDueOn(body.dueOn),
    status: cleanStatus(body.status),
    message: cleanMessage(body),
  };
}

export function formatPayAmount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, "0");
  return `${sign}$${dollars.toLocaleString("en-US")}.${rest}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatPayDueOn(dueOn: string): string {
  const match = dueOn.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dueOn;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return dueOn;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

/** Public previews stay cacheable, so they show Paid and never Overdue. */
export function payStatusLabel(status: string | null): string | null {
  return status === "paid" ? "Paid" : null;
}

export function payBalanceLabel(preview: PayPreview): string {
  if (preview.status === "paid") return "Paid";
  return "Balance due";
}

export function payDisplayAmount(preview: PayPreview): string | null {
  if (preview.status === "paid") return formatPayAmount(0);
  if (preview.amountDueCents == null) return null;
  return formatPayAmount(preview.amountDueCents);
}
