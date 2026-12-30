import { api, ApiError } from "../api";

/** Invite tokens from the email links are 64 lowercase hex characters. */
export const INVITE_TOKEN_RE = /^[a-f0-9]{64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BARN_TOKEN_KEY = "stayblz.barnInvite.tokens";
const PENDING_INVITE_KEY = "stayblz.emailInvite.pending";

export type InviteKind = "barn" | "horse";
export type EmailInviteRef = { kind: InviteKind; token: string };

export type InviteDelivery = {
  email: "sent" | "off" | "failed" | "skipped";
  text: "texting_unavailable" | "skipped" | "sent" | "failed";
};

export type HorseInvitePreview =
  | { valid: false }
  | {
      valid: true;
      horse: { id: string; name: string; breed: string };
      invitedBy: string;
      shareBps: number | null;
    };

export type BarnInvitation = {
  id: string;
  email: string;
  role: string;
  expires_at: string;
  phone?: string | null;
};

export function normalizeInviteEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

/** Optional US phone. Empty stays null. */
export function normalizeInvitePhone(value: string): { ok: true; phone: string | null } | { ok: false } {
  const raw = value.trim();
  if (!raw) return { ok: true, phone: null };
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return { ok: true, phone: `+1${digits}` };
  if (digits.length === 11 && digits.startsWith("1")) return { ok: true, phone: `+${digits}` };
  return { ok: false };
}

export function readEmailInvite(search: string): EmailInviteRef | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const horse = (params.get("horseInvite") ?? "").trim().toLowerCase();
  if (INVITE_TOKEN_RE.test(horse)) return { kind: "horse", token: horse };
  const barn = (params.get("stableInvite") ?? "").trim().toLowerCase();
  if (INVITE_TOKEN_RE.test(barn)) return { kind: "barn", token: barn };
  return null;
}

export function emailInvitePath(invite: EmailInviteRef): string {
  return invite.kind === "horse" ? `/join?horseInvite=${invite.token}` : `/join?stableInvite=${invite.token}`;
}

export function barnInviteJoinUrl(token: string, origin = typeof window !== "undefined" ? window.location.origin : "https://stayblz-app.com"): string {
  return `${origin.replace(/\/+$/, "")}/join?stableInvite=${token}`;
}

export function horseInviteJoinUrl(token: string, origin = typeof window !== "undefined" ? window.location.origin : "https://stayblz-app.com"): string {
  return `${origin.replace(/\/+$/, "")}/join?horseInvite=${token}`;
}

export function shareLabel(bps: number | null | undefined): string {
  if (bps == null) return "";
  return `${(bps / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
}

export function deliveryNotice(delivery: InviteDelivery | undefined, emailed: boolean): string {
  if (!emailed) return "Invitation created. Share the link with that teammate; no email was sent.";
  if (!delivery) return "Invitation sent.";
  if (delivery.email === "sent") {
    return delivery.text === "texting_unavailable"
      ? "Invite email sent. Text invites are coming soon."
      : "Invite email sent.";
  }
  if (delivery.email === "off" || delivery.email === "skipped") {
    return "Invitation created. Email isn't sending yet, so copy the link and share it privately.";
  }
  return "Invitation created, but the email didn't send. Copy the link and share it privately.";
}

export function inviteErrorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "invalid_email") return "Enter a valid email address.";
    if (error.code === "invalid_phone") return "Enter a valid US phone number, or leave phone blank.";
    if (error.code === "already_invited") return "That person already owns this horse or has been invited.";
    if (error.code === "coowner_limit") return "A horse can have up to 20 co-owners.";
    if (error.code === "lead_only") return "Only the lead owner can invite co-owners.";
    if (error.code === "schema_pending") return "Email invites aren't available yet.";
    if (error.code === "route_not_found") return "Email invites aren't available yet.";
    if (error.code === "auth_rate_limited" || error.status === 429) return "Too many invites in a short time. Please wait and try again.";
    if (error.code === "invalid_invitation") {
      return "This invitation is expired, already used, or addressed to a different email.";
    }
    if (error.message) return error.message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export async function fetchHorseInvitePreview(token: string, signal?: AbortSignal): Promise<HorseInvitePreview> {
  if (!INVITE_TOKEN_RE.test(token)) return { valid: false };
  try {
    const answer = await api.get<HorseInvitePreview>(`/api/public/horse-owner-invites/${encodeURIComponent(token)}`, {
      signal,
      background: true,
    });
    if (!answer || answer.valid !== true) return { valid: false };
    const name = typeof answer.horse?.name === "string" ? answer.horse.name.trim() : "";
    if (!name) return { valid: false };
    return {
      valid: true,
      horse: {
        id: String(answer.horse.id ?? ""),
        name,
        breed: typeof answer.horse.breed === "string" ? answer.horse.breed : "",
      },
      invitedBy: typeof answer.invitedBy === "string" && answer.invitedBy.trim() ? answer.invitedBy.trim() : "A Stayblz member",
      shareBps: typeof answer.shareBps === "number" ? answer.shareBps : null,
    };
  } catch {
    return { valid: false };
  }
}

export function rememberBarnInviteToken(id: string, token: string) {
  try {
    const current = readBarnInviteTokens();
    current[id] = token;
    sessionStorage.setItem(BARN_TOKEN_KEY, JSON.stringify(current));
  } catch {
    /* Copy link still works for this visit from memory. */
  }
}

export function readBarnInviteTokens(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem(BARN_TOKEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const next: Record<string, string> = {};
    for (const [id, token] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof token === "string" && INVITE_TOKEN_RE.test(token)) next[id] = token;
    }
    return next;
  } catch {
    return {};
  }
}

export function rememberPendingEmailInvite(invite: EmailInviteRef) {
  try {
    sessionStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(invite));
  } catch {
    /* The address still carries the token. */
  }
}

export function storedPendingEmailInvite(): EmailInviteRef | null {
  try {
    const raw = sessionStorage.getItem(PENDING_INVITE_KEY);
    const parsed = raw ? (JSON.parse(raw) as EmailInviteRef) : null;
    if (!parsed || (parsed.kind !== "barn" && parsed.kind !== "horse") || !INVITE_TOKEN_RE.test(parsed.token)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingEmailInvite() {
  try {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    /* Already gone. */
  }
}

export function isJoinInviteDestination(value: string): boolean {
  if (!value.startsWith("/join?")) return false;
  return readEmailInvite(value.slice(value.indexOf("?"))) !== null;
}
