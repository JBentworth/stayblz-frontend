import { api } from "../../api";
import { loadFeatures } from "../../features/flags";

/** What GET /api/features says is actually turned on. A missing key or a failed request stays off. */
export type AuthProviders = { google: boolean; passkeys: boolean; apple: boolean };

/**
 * Sign-in options from the same features route the rest of Stayblz uses.
 * This does not call /api/auth/providers. That route is not on the API.
 */
export async function loadAuthProviders(): Promise<AuthProviders> {
  const flags = await loadFeatures();
  return { google: flags.googleSignIn, passkeys: flags.passkeys, apple: flags.appleSignIn };
}

const CLIENT_ID = /^[0-9A-Za-z_-]+(?:\.[0-9A-Za-z_-]+)*\.apps\.googleusercontent\.com$/;

/** The web client id from GET /api/auth/google/config. Anything else is refused. */
export function googleClientId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  if (id.length < 20 || id.length > 200 || !CLIENT_ID.test(id)) return null;
  return id;
}

/** Called only after GET /api/features says googleSignIn is on, so a turned-off flag is not a 404. */
export async function loadGoogleClientId(): Promise<string | null> {
  try {
    const body = await api.get<unknown>("/api/auth/google/config");
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    if (raw.enabled !== true) return null;
    return googleClientId(raw.clientId);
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
  terms_required: "Confirm you're 18 or older and agree to the Terms of Service and Privacy Notice.",
};

/** Words for `?google=error&reason=`. Unknown reasons stay generic and are never shown raw. */
export function googleProblemText(reason: string): string {
  return GOOGLE_PROBLEMS[reason] ?? "Google sign-in didn't finish. Try again, or use your email and password.";
}

type GisCallback = (response: { credential?: string }) => void;
type Gis = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: GisCallback;
        context?: "signin" | "signup" | "use";
        ux_mode?: "popup" | "redirect";
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
      }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
    };
  };
};

declare global {
  interface Window {
    google?: Gis;
  }
}

/** Google's sign-in script. A test can set window.google first and this will not add a tag. */
export function loadGoogleIdentity(): Promise<Gis> {
  if (window.google?.accounts?.id?.renderButton) return Promise.resolve(window.google);
  return new Promise((resolve, reject) => {
    const ready = () => (window.google?.accounts?.id?.renderButton ? resolve(window.google) : reject(new Error("Google sign-in couldn't be loaded.")));
    const found = document.querySelector<HTMLScriptElement>("script[data-stayblz-gis]");
    if (found) {
      found.addEventListener("load", ready, { once: true });
      found.addEventListener("error", () => reject(new Error("Google sign-in couldn't be loaded.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.stayblzGis = "1";
    script.onload = ready;
    script.onerror = () => reject(new Error("Google sign-in couldn't be loaded."));
    document.head.appendChild(script);
  });
}
