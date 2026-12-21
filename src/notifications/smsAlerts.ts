/** One kind of alert that can also arrive by text. */
export type SmsAlertType = {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
};

/** The signed-in member's text-alert choices. Contract: docs/sms-alerts.md. */
export type SmsAlertSettings = {
  phone: string | null;
  phoneDisplay: string | null;
  optedIn: boolean;
  enabled: boolean;
  types: SmsAlertType[];
};

export const DEFAULT_SMS_TYPES: SmsAlertType[] = [
  {
    key: "racing",
    label: "Racing you follow",
    description: "Entries, scratches, results, and workouts.",
    enabled: true,
  },
  {
    key: "tune_in",
    label: "Tune-in alerts",
    description: "When a horse you follow is about to race or is live.",
    enabled: true,
  },
  {
    key: "billing",
    label: "Billing and payments",
    description: "Bills, receipts, and failed charges.",
    enabled: true,
  },
  {
    key: "stables",
    label: "Your stables",
    description: "Invitations and team changes.",
    enabled: false,
  },
  {
    key: "horses",
    label: "My horses",
    description: "Co-owner invites and changes waiting for you.",
    enabled: false,
  },
];

const TYPE_KEY = /^[a-z][a-z0-9_]{1,29}$/;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function flag(value: unknown, fallback = false): boolean {
  if (value === true || value === "on" || value === "true") return true;
  if (value === false || value === "off" || value === "false") return false;
  return fallback;
}

/** US 10-digit numbers become +1. Anything else must already look like E.164. Same rule as the API. */
export function normalizePhoneE164(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const plus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  const national = !plus && digits.length === 10 ? `1${digits}` : digits;
  if (national.length < 8 || national.length > 15) return null;
  if (national.startsWith("0")) return null;
  return `+${national}`;
}

/** Show a US number as (859) 555-0199. Other numbers stay in E.164. */
export function formatPhoneDisplay(phone: string | null | undefined, fallback?: string | null): string {
  const shown = text(fallback);
  if (shown) return shown;
  const e164 = phone ? normalizePhoneE164(phone) ?? phone : "";
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (us) return `(${us[1]}) ${us[2]}-${us[3]}`;
  return e164;
}

function readType(value: unknown, fallback?: SmsAlertType): SmsAlertType | null {
  if (typeof value === "boolean" && fallback) return { ...fallback, enabled: value };
  const row = record(value);
  const key = text(row.key) || fallback?.key || "";
  if (!TYPE_KEY.test(key)) return null;
  const known = DEFAULT_SMS_TYPES.find((item) => item.key === key);
  return {
    key,
    label: text(row.label) || fallback?.label || known?.label || key.replace(/_/g, " "),
    description: text(row.description) || fallback?.description || known?.description || "",
    enabled: flag(row.enabled ?? row.on ?? row.sms, fallback?.enabled ?? known?.enabled ?? false),
  };
}

function readTypes(source: Record<string, unknown>): SmsAlertType[] {
  const raw = source.types ?? source.categories ?? source.alertTypes;
  if (Array.isArray(raw)) {
    const rows = raw.map((item) => readType(item)).filter((item): item is SmsAlertType => !!item);
    if (rows.length) return rows;
  }
  if (raw && typeof raw === "object") {
    const map = raw as Record<string, unknown>;
    const keys = [...new Set([...DEFAULT_SMS_TYPES.map((item) => item.key), ...Object.keys(map)])];
    return keys
      .filter((key) => TYPE_KEY.test(key))
      .map((key) => {
        const known = DEFAULT_SMS_TYPES.find((item) => item.key === key);
        return readType(map[key], known ?? { key, label: key.replace(/_/g, " "), description: "", enabled: false });
      })
      .filter((item): item is SmsAlertType => !!item);
  }
  return DEFAULT_SMS_TYPES.map((item) => ({ ...item }));
}

export function emptySmsAlerts(): SmsAlertSettings {
  return {
    phone: null,
    phoneDisplay: null,
    optedIn: false,
    enabled: false,
    types: DEFAULT_SMS_TYPES.map((item) => ({ ...item })),
  };
}

/** Read GET/PUT `/api/notifications/sms`, including a nested `sms` object and a few alias names. */
export function parseSmsAlerts(body: unknown): SmsAlertSettings {
  const root = record(body);
  const source = Object.keys(record(root.sms)).length ? record(root.sms) : root;
  const phoneRaw = text(source.phone) || text(source.mobile) || text(source.phoneE164) || text(source.phone_e164);
  const phone = phoneRaw ? normalizePhoneE164(phoneRaw) ?? phoneRaw : null;
  const optedIn = flag(source.optedIn ?? source.smsOptIn ?? source.consent ?? source.opted_in);
  const enabled = optedIn && !!phone && flag(source.enabled ?? source.smsEnabled ?? source.sms_enabled);
  return {
    phone,
    phoneDisplay: text(source.phoneDisplay) || text(source.phone_display) || null,
    optedIn,
    enabled,
    types: readTypes(source),
  };
}

export function smsRouteMissing(error: unknown) {
  const status = error && typeof error === "object" && "status" in error ? Number((error as { status?: unknown }).status) : 0;
  const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  return status === 404 || status === 405 || status === 501 || code === "route_not_found";
}
