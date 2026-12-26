/** The signed-in member's text-alert choices. Contract: docs/sms-alerts.md. */
export type SmsAlertSettings = {
  phone: string | null;
  phoneDisplay: string | null;
  alertsOptedIn: boolean;
  carrierOptedOut: boolean;
  consentText: string;
  consentAcceptedAt: string | null;
  sendingReady: boolean;
};

export const DEFAULT_CONSENT_TEXT =
  "I agree to receive Stayblz alert texts at this mobile number, including racing alerts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. Reply START to opt back in. We will not share mobile information with third parties for promotional or marketing purposes.";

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

export function emptySmsAlerts(): SmsAlertSettings {
  return {
    phone: null,
    phoneDisplay: null,
    alertsOptedIn: false,
    carrierOptedOut: false,
    consentText: DEFAULT_CONSENT_TEXT,
    consentAcceptedAt: null,
    sendingReady: true,
  };
}

/** Read GET/PUT `/api/sms/alerts`, including a nested `sms` object and a few older alias names. */
export function parseSmsAlerts(body: unknown): SmsAlertSettings {
  const root = record(body);
  const source = Object.keys(record(root.sms)).length && (record(root.sms).phone !== undefined || record(root.sms).alertsOptedIn !== undefined)
    ? record(root.sms)
    : root;
  const phoneRaw = text(source.phone) || text(source.mobile) || text(source.phoneE164) || text(source.phone_e164);
  const phone = phoneRaw ? normalizePhoneE164(phoneRaw) ?? phoneRaw : null;
  const alertsOptedIn = flag(source.alertsOptedIn ?? source.optedIn ?? source.smsOptIn ?? source.enabled ?? source.smsEnabled);
  const sendingReady = source.sendingReady === undefined && source.sending_ready === undefined
    ? true
    : flag(source.sendingReady ?? source.sending_ready);
  return {
    phone,
    phoneDisplay: text(source.phoneDisplay) || text(source.phone_display) || null,
    alertsOptedIn: !!phone && alertsOptedIn && !flag(source.carrierOptedOut ?? source.carrier_opted_out),
    carrierOptedOut: flag(source.carrierOptedOut ?? source.carrier_opted_out),
    consentText: text(source.consentText) || text(source.consent_text) || DEFAULT_CONSENT_TEXT,
    consentAcceptedAt: text(source.consentAcceptedAt) || text(source.consent_accepted_at) || null,
    sendingReady,
  };
}

export function smsRouteMissing(error: unknown) {
  const status = error && typeof error === "object" && "status" in error ? Number((error as { status?: unknown }).status) : 0;
  const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  return status === 404 || status === 405 || status === 501 || code === "route_not_found";
}

/** Plain words for the settings card. Never prints an API field name. */
export function smsStatusNote(settings: Pick<SmsAlertSettings, "sendingReady" | "carrierOptedOut" | "alertsOptedIn">): string {
  if (settings.carrierOptedOut) {
    return "This number replied STOP. Reply START to that Stayblz text, then turn text alerts back on here.";
  }
  if (!settings.sendingReady) {
    return "Stayblz isn't sending text alerts yet. You can still save your number and choice.";
  }
  if (settings.alertsOptedIn) {
    return "Text alerts are on. Each text includes a link back to Stayblz.";
  }
  return "Text alerts are off. Stayblz will not text this number.";
}
