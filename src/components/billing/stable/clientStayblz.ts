import { ApiError } from "../../../api";
import type { ClientInviteResult, StayblzInvite, StayblzMember } from "./stableBillingApi";

const ID = /^[A-Za-z0-9_-]{1,80}$/;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Person id for POST /api/messages/people/:id/chat. Profile path is the fallback. */
export function memberChatId(member: StayblzMember): string {
  const direct = text(member.id) || text(member.userId);
  if (ID.test(direct)) return direct;
  const path = text(member.profilePath);
  const match = path.match(/\/community\/people\/([A-Za-z0-9_-]{1,80})(?:[/?#]|$)/);
  return match?.[1] ?? "";
}

/** Where the Stayblz member badge goes. An outside address is ignored. */
export function memberProfilePath(member: StayblzMember): string {
  const raw = text(member.profilePath);
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") && !raw.includes("://")) return raw;
  const id = memberChatId(member);
  return id ? `/community/people/${encodeURIComponent(id)}` : "/community";
}

export function inviteWhen(invite: StayblzInvite | null | undefined): string {
  return text(invite?.invitedAt) || text(invite?.sentAt) || text(invite?.createdAt) || text(invite?.at);
}

/** Signup link used when the invite API is not deployed yet. */
export function barnSignupLink(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/signup?ref=barn`;
}

function safeHttpUrl(raw: string, origin: string): string {
  if (raw.startsWith("/") && !raw.startsWith("//")) return `${origin.replace(/\/+$/, "")}${raw}`;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    /* not a url */
  }
  return "";
}

/** Prefer the API's invite URL. Anything else becomes the signup fallback. */
export function readInviteUrl(result: unknown, origin: string): string {
  const root = record(result);
  const invite = record(root.invite);
  const raw = text(root.url) || text(root.link) || text(root.inviteUrl) || text(invite.url) || text(invite.link);
  return safeHttpUrl(raw, origin) || barnSignupLink(origin);
}

export function channelDelivered(result: ClientInviteResult, channel: "link" | "sms" | "email"): boolean {
  if (channel === "link") return true;
  const invite = result.invite;
  const flags = [result.delivered, result.sent, result.providerActive, invite?.delivered, invite?.providerActive];
  if (flags.some((flag) => flag === false)) return false;
  const provider = `${result.provider ?? ""} ${invite?.provider ?? ""}`;
  if (/inactive|unavailable|unconfigured|not_configured|\boff\b|\bnone\b/i.test(provider)) return false;
  return true;
}

/** missing = the route isn't deployed. manual = text or email isn't switched on. */
export function inviteFailure(error: unknown): "missing" | "manual" | "error" {
  if (!(error instanceof ApiError)) return "error";
  const code = error.code ?? "";
  if (/missing_phone|missing_email|invalid|validation|client_not_found|not_a_client/.test(code)) return "error";
  if (error.status === 501 || code === "route_not_found") return "missing";
  if (error.status === 404) return "missing";
  if (error.status === 409 || error.status === 422 || error.status === 503) return "manual";
  return "error";
}

export function readInviteStamp(result: ClientInviteResult): string {
  return text(result.invitedAt) || text(result.sentAt) || text(result.invite?.invitedAt) || text(result.invite?.sentAt);
}

export function smsHref(phone: string, body: string): string {
  const cleaned = phone.trim().replace(/[^\d+]/g, "");
  return `sms:${cleaned}?body=${encodeURIComponent(body)}`;
}

export function mailtoHref(email: string, subject: string, body: string): string {
  return `mailto:${email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function readPublicInvite(body: unknown): { barnName: string; clientName: string; status: string; valid: boolean } {
  const root = record(body);
  const invite = record(root.invite);
  const valid = root.valid !== false && invite.valid !== false;
  const barn =
    text(invite.barnName) || text(invite.stableName) || text(root.barnName) || text(root.stableName) || (valid ? "A barn" : "");
  const clientName = text(invite.clientName) || text(invite.name) || text(root.clientName) || text(root.name) || text(root.clientFirstName);
  const status = text(invite.status) || text(root.status) || (root.alreadyAccepted === true ? "accepted" : "pending");
  return { barnName: barn, clientName, status, valid };
}
