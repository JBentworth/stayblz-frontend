import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../api";
import { TERMS_VERSION } from "../../content/legal";
import { allowedDestination, rememberAuthReturn } from "../../authDestination";
import { attributionFromSearch } from "../../share/links";
import type { User } from "../../types";
import { googleAuthorizeUrl, loadAuthProviders } from "./providers";
import { deviceSignInLabel, platformPasskeyReady, signInWithPasskey } from "./webauthn";

type Props = {
  mode: "login" | "signup";
  destination: string;
  remember: boolean;
  agreed: boolean;
  busy: boolean;
  search: string;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onSignedIn: (user: User, token?: string) => void;
};

/** Official Google "G". Brand colors stay on the mark; the button around it is Stayblz glass. */
function GoogleMark() {
  return (
    <svg className="au-google-mark" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

function FaceMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5V8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M16 20h2.5a1.5 1.5 0 0 0 1.5-1.5V16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="9" cy="10" r="0.9" fill="currentColor" />
      <circle cx="15" cy="10" r="0.9" fill="currentColor" />
      <path d="M9.2 15.1c.7.7 1.7 1.1 2.8 1.1s2.1-.4 2.8-1.1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Google and device passkeys above the email form. Hidden until the API says that option is on.
 * A browser without passkeys gets a short note instead of a button that can't work.
 */
export default function OtherSignIn({ mode, destination, remember, agreed, busy, search, onBusy, onError, onSignedIn }: Props) {
  const [google, setGoogle] = useState(false);
  const [passkeys, setPasskeys] = useState(false);
  const [support, setSupport] = useState<"pending" | "ready" | "none">("pending");
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<"" | "google" | "passkey">("");
  const lock = useRef(false);
  const label = deviceSignInLabel();

  useEffect(() => {
    let live = true;
    loadAuthProviders().then(async (next) => {
      if (!live) return;
      setGoogle(next.google);
      setPasskeys(next.passkeys);
      if (next.passkeys) setSupport((await platformPasskeyReady()) ? "ready" : "none");
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  async function startGoogle() {
    if (busy || lock.current) return;
    if (mode === "signup" && !agreed) {
      onError("Confirm you're 18 or older and agree to the Terms of Use and Privacy Notice.");
      return;
    }
    lock.current = true;
    setPending("google");
    onBusy(true);
    onError("");
    try {
      const answer = await api.post<{ url?: unknown }>("/api/auth/google/start", {
        remember: mode === "login" ? remember : true,
        ...(allowedDestination(destination) ? { returnTo: destination } : {}),
        ...attributionFromSearch(search),
        ...(mode === "signup"
          ? { acceptTerms: true, ageConfirmed: true, termsVersion: TERMS_VERSION, marketingOptIn: false }
          : {}),
      });
      const url = googleAuthorizeUrl(answer.url);
      if (!url) throw new Error("Google sign-in didn't start. Try again, or use your email and password.");
      rememberAuthReturn(destination);
      window.location.assign(url);
    } catch (reason) {
      lock.current = false;
      setPending("");
      onBusy(false);
      if (reason instanceof ApiError && (reason.status === 404 || reason.code === "google_unconfigured")) {
        setGoogle(false);
        onError("Google sign-in isn't available right now.");
        return;
      }
      onError(reason instanceof Error ? reason.message : "Google sign-in didn't start. Try again.");
    }
  }

  async function startPasskey() {
    if (busy || lock.current) return;
    lock.current = true;
    setPending("passkey");
    onBusy(true);
    onError("");
    try {
      const session = await signInWithPasskey(remember);
      onSignedIn(session.user, session.token);
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 404 || reason.code === "passkeys_unconfigured")) {
        setPasskeys(false);
        onError("Device sign-in isn't available right now.");
        return;
      }
      if (reason instanceof DOMException && (reason.name === "NotAllowedError" || reason.name === "AbortError")) {
        onError("Device sign-in was cancelled.");
        return;
      }
      onError(reason instanceof Error ? reason.message : "Device sign-in didn't finish. Try again, or use your email and password.");
    } finally {
      lock.current = false;
      setPending("");
      onBusy(false);
    }
  }

  if (!ready) return null;
  const showPasskey = mode === "login" && passkeys;
  if (!google && !showPasskey) return null;
  const held = busy || pending !== "";

  return (
    <div className="au-alt">
      <p className="au-alt-kicker">Other ways</p>
      {google && (
        <button type="button" className="au-google" onClick={() => void startGoogle()} disabled={held}>
          <GoogleMark />
          {pending === "google" ? "Continuing to Google…" : "Continue with Google"}
        </button>
      )}
      {showPasskey && support === "ready" && (
        <button type="button" className="au-passkey" onClick={() => void startPasskey()} disabled={held}>
          <FaceMark />
          {pending === "passkey" ? "Waiting for this device…" : label}
        </button>
      )}
      {showPasskey && support === "none" && (
        <p className="au-alt-note" role="note">
          This browser can't use Face ID, a fingerprint, or a device passkey.
        </p>
      )}
      <p className="au-or">or</p>
    </div>
  );
}
