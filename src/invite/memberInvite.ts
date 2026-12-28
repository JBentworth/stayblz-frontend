import { api } from "../api";

/** Personal member invite link (V1). Uses this site's origin so previews and local builds work too. */
export const JOIN_START = "/join/start";
const JOIN_REF_KEY = "stayblz.join.ref";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function memberInviteUrl(userId: string, origin = typeof window !== "undefined" ? window.location.origin : "https://stayblz-app.com"): string {
  const params = new URLSearchParams();
  if (UUID.test(userId.trim())) params.set("ref", userId.trim());
  params.set("utm_source", "member_invite");
  params.set("utm_medium", "share");
  params.set("utm_campaign", "invite_v1");
  return `${origin.replace(/\/+$/, "")}/join?${params.toString()}`;
}

/**
 * The older dashboard "Invite & Share Stayblz" card shows the growth API's referral link, which still points at
 * the home page (https://stayblz-app.com/?ref=<id>&utm_source=invite&...). Send it to the personalized /join page
 * instead, keeping the ref and every UTM tag exactly as the API sent them. Links already on /join, or without a
 * ref, are returned unchanged.
 */
export function inviteCardJoinUrl(raw: string, origin = typeof window !== "undefined" ? window.location.origin : "https://stayblz-app.com"): string {
  const value = raw.trim();
  if (!value) return "";
  const site = origin.replace(/\/+$/, "");
  try {
    const parsed = new URL(value, `${site}/`);
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    if (path === "/" && parsed.searchParams.has("ref")) parsed.pathname = "/join";
    return `${parsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return /^https?:\/\//i.test(value) || value.startsWith("/") ? value : `${site}/${value}`;
  }
}

export const INVITE_MESSAGE = "Join me on Stayblz — free live racing on Stayblz TV, horse alerts, and barn tools:";

/** Message body for sms:, mailto:, and clipboard fallbacks, which have no separate link field, so the link goes in the text once. */
export function inviteShareText(url: string): string {
  return `${INVITE_MESSAGE} ${url}`;
}

/**
 * Text for the system share sheet (navigator.share). It carries no link and no trailing colon: the link is passed
 * separately as `url`, and iOS Messages appends `url` to the text, so a link in the text produced two identical
 * stayblz-app.com preview cards (SB-116).
 */
export const INVITE_NATIVE_TEXT = INVITE_MESSAGE.replace(/:\s*$/, ".");

export function inviteNativeShareData(url: string): { title: string; text: string; url: string } {
  return { title: "Join me on Stayblz", text: INVITE_NATIVE_TEXT, url };
}

/** The ref on a /join link, only when it is a UUID. */
export function joinRef(search: string): string {
  const ref = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("ref") ?? "";
  return UUID.test(ref) ? ref.toLowerCase() : "";
}

/** Keeps the inviter's ref for the post-signup hook screen (same tab only). */
export function rememberJoinRef(ref: string): void {
  try {
    if (ref) sessionStorage.setItem(JOIN_REF_KEY, ref);
    else sessionStorage.removeItem(JOIN_REF_KEY);
  } catch {
    /* The hook screen still shows today's horses. */
  }
}

export function storedJoinRef(): string {
  try {
    const ref = sessionStorage.getItem(JOIN_REF_KEY) ?? "";
    return UUID.test(ref) ? ref : "";
  } catch {
    return "";
  }
}

export type InvitePreview =
  | { valid: false }
  | { valid: true; displayName: string; roleLabel: string | null; horses: { id: string; name: string }[] };

/** Best-effort public preview. Any failure reads as no inviter, so /join always shows the signup form. */
export async function fetchInvitePreview(ref: string, signal?: AbortSignal): Promise<InvitePreview> {
  if (!UUID.test(ref)) return { valid: false };
  try {
    const answer = await api.get<InvitePreview>(`/api/public/invite-preview?ref=${encodeURIComponent(ref)}`, { signal, background: true });
    if (!answer || answer.valid !== true) return { valid: false };
    const displayName = typeof answer.displayName === "string" && answer.displayName.trim() ? answer.displayName.trim().slice(0, 130) : "A Stayblz member";
    const horses = Array.isArray(answer.horses)
      ? answer.horses
          .filter((h) => h && typeof h.id === "string" && typeof h.name === "string" && h.name.trim())
          .slice(0, 4)
          .map((h) => ({ id: h.id, name: h.name.trim() }))
      : [];
    return { valid: true, displayName, roleLabel: typeof answer.roleLabel === "string" ? answer.roleLabel : null, horses };
  } catch {
    return { valid: false };
  }
}

/** Getting Started "share or invite" step, from the Invite sheet. Best-effort and never blocks sharing. */
export function trackInviteShared(channel: "copy" | "native" | "sms"): void {
  void api
    .post(
      "/api/dashboard/growth/events",
      { event: "onboarding_share_completed", stepKey: "share_or_invite", channel, surface: "invite_sheet", completedCount: 0 },
      { background: true },
    )
    .catch(() => undefined);
}
