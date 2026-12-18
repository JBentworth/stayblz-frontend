import { api } from "../../api";

/** What GET /api/auth/providers says is actually turned on. A missing route or a false flag stays off. */
export type AuthProviders = { google: boolean; passkeys: boolean };

const OFF: AuthProviders = { google: false, passkeys: false };

/**
 * Public config for the sign-in card. Anything other than an explicit `true` hides that button,
 * including a 404 while the API does not have the route yet.
 */
export async function loadAuthProviders(): Promise<AuthProviders> {
  try {
    const body = await api.get<unknown>("/api/auth/providers");
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    return { google: raw.google === true, passkeys: raw.passkeys === true };
  } catch {
    return OFF;
  }
}

/** Only an https address on accounts.google.com is followed. Anything else is refused. */
export function googleAuthorizeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 20 || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "accounts.google.com") return null;
    return url.toString();
  } catch {
    return null;
  }
}

const GOOGLE_PROBLEMS: Record<string, string> = {
  access_denied: "Google sign-in was cancelled.",
  unconfigured: "Google sign-in isn't available right now.",
  unavailable: "Google sign-in is unavailable. Try again shortly.",
  email_unverified: "Google didn't confirm that email. Use your email and password instead.",
  account_suspended: "This account can't sign in. Contact Stayblz.",
  terms_required: "Confirm you're 18 or older and agree to the Terms of Use and Privacy Notice.",
};

/** Words for `?google=error&reason=`. Unknown reasons stay generic and are never shown raw. */
export function googleProblemText(reason: string): string {
  return GOOGLE_PROBLEMS[reason] ?? "Google sign-in didn't finish. Try again, or use your email and password.";
}
