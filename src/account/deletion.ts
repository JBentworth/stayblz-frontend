/** Signed-in account deletion preview and error copy. Matches stayblz-backend docs/account-deletion-api.md. */

export const DELETE_CONFIRM = "DELETE";
/** Preview must finish quickly enough that Security never sits on a spinner. */
export const DELETION_PREVIEW_TIMEOUT_MS = 8_000;

export type DeletionPreview = {
  confirmPhrase: string;
  reauth: { password: boolean; recentSessionMinutes: number };
  subscriptions: { id: string; planId: string; status: string }[];
  sharedStables: { id: string; name: string; successorRole: string | null }[];
  horsesKeptForOthers: { id: string; name: string; reason: string }[];
  blockers: { code: string; message: string }[];
};

export type DeletionResult = {
  ok: boolean;
  deleted: boolean;
  alreadyDeleted: boolean;
  transferredStables: { stableId: string; name: string; newOwnerId: string }[];
  transferredHorses: unknown[];
  keptHorses: { horseId: string; name: string }[];
};

export const DELETED_ITEMS = [
  "Your profile, phone, avatar, Google link, and passkeys",
  "Follows, notes, personal settings, and notification preferences",
  "Horses that belong only to this account",
  "Every signed-in session on every device",
];

export const KEPT_ITEMS = [
  "Billing, invoices, payments, and tax records",
  "Shared barns, which pass to a remaining manager or member",
  "Horses with a co-owner or in someone else's care",
  "Other people's messages, with the sender shown as Deleted user",
];

export function horseKeepReason(reason: string) {
  if (reason === "co_owner") return "has a co-owner";
  if (reason === "in_care") return "is in someone else's care";
  return "stays with another member";
}

export function deletionErrorMessage(code: string | undefined, fallback: string) {
  switch (code) {
    case "confirm_required":
      return "Type DELETE to confirm.";
    case "reauth_required":
      return "Enter your password, or sign in again and delete the account within 15 minutes.";
    case "reauth_failed":
      return "Enter the current password for this account.";
    case "not_allowed":
      return "This account cannot be deleted here.";
    case "account_suspended":
      return "This account is closed or suspended. Email jason@stayblz.com if you still need help.";
    case "payment_in_progress":
      return "A payment is still going through. Wait for it to finish, then delete the account.";
    case "payout_in_progress":
      return "A barn payout is still in progress. Wait for it to finish, then delete the account.";
    case "deletion_blocked":
      return "A shared barn could not be handed to another member. Ask a remaining member to take ownership, then try again.";
    case "auth_rate_limited":
      return "Too many deletion attempts. Wait a few minutes and try again.";
    case "schema_pending":
    case "route_not_found":
      return "Account deletion isn't available yet. Nothing was deleted.";
    case "unavailable":
      return "Account deletion is unavailable right now. Nothing was deleted.";
    default:
      return fallback || "The account could not be deleted. Nothing was deleted.";
  }
}

export function readDeletionPreview(body: unknown): DeletionPreview | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const reauth = raw.reauth && typeof raw.reauth === "object" ? (raw.reauth as Record<string, unknown>) : {};
  return {
    confirmPhrase: typeof raw.confirmPhrase === "string" ? raw.confirmPhrase : DELETE_CONFIRM,
    reauth: {
      password: reauth.password !== false,
      recentSessionMinutes: typeof reauth.recentSessionMinutes === "number" ? reauth.recentSessionMinutes : 15,
    },
    subscriptions: Array.isArray(raw.subscriptions) ? (raw.subscriptions as DeletionPreview["subscriptions"]) : [],
    sharedStables: Array.isArray(raw.sharedStables) ? (raw.sharedStables as DeletionPreview["sharedStables"]) : [],
    horsesKeptForOthers: Array.isArray(raw.horsesKeptForOthers)
      ? (raw.horsesKeptForOthers as DeletionPreview["horsesKeptForOthers"])
      : [],
    blockers: Array.isArray(raw.blockers) ? (raw.blockers as DeletionPreview["blockers"]) : [],
  };
}
