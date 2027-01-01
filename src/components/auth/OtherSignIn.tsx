import { useEffect, useRef, useState } from "react";
import { useTheme } from "../../theme";
import { api, ApiError } from "../../api";
import { TERMS_VERSION } from "../../content/legal";
import { attributionFromSearch } from "../../share/links";
import { REAL_PERSON_NAME_MESSAGE, isInvalidPersonName, personNameApiMessage, validateRealPersonName } from "../../realPersonName";
import type { User } from "../../types";
import { googleButtonWidth } from "./googleButton";
import { loadAuthProviders, loadGoogleClientId, loadGoogleIdentity } from "./providers";
import { deviceSignInLabel, passkeySignInProblem, platformPasskeyReady, signInWithPasskey } from "./webauthn";
import { clearPasskeyJustUsed, faceIdStandaloneUnsupportedMessage, iosHomeScreenApp } from "./passkeyPrompt";
import { signInWithApple } from "../../lib/appleSignIn";
import { TERMS_VERSION as APPLE_TERMS } from "../../content/legal";

type Props = {
  mode: "login" | "signup";
  destination: string;
  remember: boolean;
  agreed: boolean;
  firstName: string;
  lastName: string;
  busy: boolean;
  search: string;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onSignedIn: (user: User, token?: string) => void;
};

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
export default function OtherSignIn({ mode, remember, agreed, firstName, lastName, busy, search, onBusy, onError, onSignedIn }: Props) {
  const [theme] = useTheme();
  const [google, setGoogle] = useState(false);
  const [clientId, setClientId] = useState("");
  const [passkeys, setPasskeys] = useState(false);
  const [apple, setApple] = useState(false);
  const [support, setSupport] = useState<"pending" | "ready" | "none">("pending");
  const [ready, setReady] = useState(false);
  const [googleProblem, setGoogleProblem] = useState("");
  const [pending, setPending] = useState<"" | "passkey">("");
  const [finish, setFinish] = useState<{ idToken: string; firstName: string; lastName: string; agree: boolean } | null>(null);
  const [nameError, setNameError] = useState("");
  const finishOpen = useRef(false);
  finishOpen.current = !!finish;
  const lock = useRef(false);
  const googleSlot = useRef<HTMLDivElement>(null);
  const latest = useRef({ mode, remember, agreed, firstName, lastName, search });
  latest.current = { mode, remember, agreed, firstName, lastName, search };
  const label = deviceSignInLabel();
  const googleInSafari = iosHomeScreenApp();

  useEffect(() => {
    let live = true;
    loadAuthProviders().then(async (next) => {
      if (!live) return;
      setPasskeys(next.passkeys);
      setApple(next.apple);
      if (next.passkeys) setSupport((await platformPasskeyReady()) ? "ready" : "none");
      if (next.google) {
        const id = await loadGoogleClientId();
        if (!live) return;
        if (id) {
          setClientId(id);
          setGoogle(true);
        }
      }
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  async function completeGoogle(idToken: string, extra: Record<string, unknown> = {}) {
    clearPasskeyJustUsed();
    const current = latest.current;
    const typedFirst = (typeof extra.firstName === "string" ? extra.firstName : current.firstName).trim();
    const typedLast = (typeof extra.lastName === "string" ? extra.lastName : current.lastName).trim();
    if (current.mode === "signup" && typedFirst && typedLast) {
      const nameProblem = validateRealPersonName(typedFirst, typedLast);
      if (nameProblem) {
        setNameError(nameProblem);
        if (!finishOpen.current) onError(nameProblem);
        return;
      }
    }
    setNameError("");
    const account =
      current.mode === "signup" && current.agreed
        ? {
            acceptTerms: true,
            ageConfirmed: true,
            termsVersion: TERMS_VERSION,
            marketingOptIn: false,
            firstName: typedFirst,
            lastName: typedLast,
          }
        : {};
    try {
      const answer = await api.post<{ user?: User; token?: string }>("/api/auth/google", {
        idToken,
        remember: current.mode === "login" ? current.remember : true,
        ...attributionFromSearch(current.search),
        ...account,
        ...extra,
      });
      if (!answer.user?.id) throw new Error("Google sign-in didn't finish. Try again, or use your email and password.");
      setFinish(null);
      onSignedIn(answer.user, answer.token);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409 && reason.code === "signup_required") {
        const details = reason.details;
        setFinish({
          idToken,
          firstName: typeof details.firstName === "string" ? details.firstName : current.firstName,
          lastName: typeof details.lastName === "string" ? details.lastName : current.lastName,
          agree: false,
        });
        onError(personNameApiMessage(reason, "Enter your name to create your Stayblz account."));
        return;
      }
      if (reason instanceof ApiError && (reason.status === 404 || reason.code === "google_not_configured" || reason.code === "google_unconfigured")) {
        setGoogle(false);
        setClientId("");
        onError("Google sign-in isn't available right now.");
        return;
      }
      const message = personNameApiMessage(reason, "Google sign-in didn't finish. Try again.");
      if (isInvalidPersonName(reason)) {
        setNameError(REAL_PERSON_NAME_MESSAGE);
        if (!finishOpen.current) onError(message);
        return;
      }
      onError(message);
    }
  }

  useEffect(() => {
    const slot = googleSlot.current;
    if (!google || !clientId || !slot || finish || googleInSafari) return;
    let cancel = false;
    setGoogleProblem("");
    loadGoogleIdentity()
      .then((gis) => {
        if (cancel || !googleSlot.current) return;
        googleSlot.current.replaceChildren();
        gis.accounts.id.initialize({
          client_id: clientId,
          context: latest.current.mode === "signup" ? "signup" : "signin",
          ux_mode: "popup",
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (response) => {
            if (!response.credential) {
              onError("Google sign-in didn't finish. Try again, or use your email and password.");
              return;
            }
            if (latest.current.mode === "signup" && !latest.current.agreed) {
              onError("Confirm you're 18 or older and agree to the Terms of Service and Privacy Notice.");
              return;
            }
            if (latest.current.mode === "signup") {
              const nameProblem = validateRealPersonName(latest.current.firstName, latest.current.lastName);
              if (nameProblem) {
                setNameError(nameProblem);
                onError(nameProblem);
                return;
              }
            }
            void completeGoogle(response.credential);
          },
        });
        const width = googleButtonWidth(googleSlot.current.clientWidth);
        gis.accounts.id.renderButton(googleSlot.current, {
          type: "standard",
          theme: theme === "dark" ? "filled_black" : "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width,
        });
        window.setTimeout(() => {
          if (cancel || !googleSlot.current) return;
          if (!googleSlot.current.querySelector("iframe, [role='button']")) {
            setGoogleProblem("Google sign-in couldn't draw its button. Use email and password, or try again.");
          }
        }, 1200);
      })
      .catch((reason) => {
        if (!cancel) onError(reason instanceof Error ? reason.message : "Google sign-in couldn't be loaded.");
      });
    return () => {
      cancel = true;
    };
  }, [google, clientId, theme, finish, googleInSafari]);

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
      onError(passkeySignInProblem(reason));
    } finally {
      lock.current = false;
      setPending("");
      onBusy(false);
    }
  }

  if (!ready) return null;
  const showPasskey = mode === "login" && passkeys;
  if (!google && !showPasskey && !apple) return null;
  const held = busy || pending !== "";

  return (
    <div className="au-alt">
      <p className="au-alt-kicker">Other ways</p>
      {apple && !finish && (
        <button
          type="button"
          className="au-passkey"
          disabled={held}
          onClick={() => {
            if (lock.current) return;
            lock.current = true;
            onBusy(true);
            onError("");
            void signInWithApple({
              remember,
              ...(mode === "signup" && agreed
                ? { acceptTerms: true, ageConfirmed: true, termsVersion: APPLE_TERMS, firstName, lastName }
                : {}),
            })
              .then((answer) => onSignedIn(answer.user))
              .catch((reason) => onError(reason instanceof Error ? reason.message : "Sign in with Apple didn't finish."))
              .finally(() => {
                lock.current = false;
                onBusy(false);
              });
          }}
        >
          Sign in with Apple
        </button>
      )}
      {google && !finish && googleInSafari && (
        <>
          <p className="au-alt-note" role="note">
            Google sign-in opens in Safari
          </p>
          <a className="au-passkey" href="https://stayblz-app.com/login" target="_blank" rel="noopener noreferrer">
            Open Stayblz in Safari
          </a>
        </>
      )}
      {google && !finish && !googleInSafari && <div className="au-google-slot" ref={googleSlot} />}
      {googleProblem ? <p className="au-alt-note" role="alert">{googleProblem}</p> : null}
      {finish && (
        <form
          className="au-google-finish"
          onSubmit={(event) => {
            event.preventDefault();
            if (!finish.agree) {
              onError("Confirm you're 18 or older and agree to the Terms of Service and Privacy Notice.");
              return;
            }
            const nameProblem = validateRealPersonName(finish.firstName, finish.lastName);
            if (nameProblem) {
              setNameError(nameProblem);
              return;
            }
            onBusy(true);
            onError("");
            setNameError("");
            void completeGoogle(finish.idToken, {
              acceptTerms: true,
              ageConfirmed: true,
              termsVersion: TERMS_VERSION,
              marketingOptIn: false,
              firstName: finish.firstName.trim(),
              lastName: finish.lastName.trim(),
            }).finally(() => onBusy(false));
          }}
        >
          <p className="au-alt-note">Google confirmed the email. Add your name and agreement to create the account.</p>
          <label className="au-field">
            <span>First name</span>
            <input
              value={finish.firstName}
              onChange={(event) => {
                setFinish({ ...finish, firstName: event.target.value });
                if (nameError) setNameError("");
              }}
              maxLength={60}
              required
              aria-invalid={!!nameError || undefined}
              aria-describedby={nameError ? "au-google-name-error" : undefined}
            />
          </label>
          <label className="au-field">
            <span>Last name</span>
            <input
              value={finish.lastName}
              onChange={(event) => {
                setFinish({ ...finish, lastName: event.target.value });
                if (nameError) setNameError("");
              }}
              maxLength={60}
              required
              aria-invalid={!!nameError || undefined}
              aria-describedby={nameError ? "au-google-name-error" : undefined}
            />
          </label>
          {nameError && (
            <p className="au-name-error" id="au-google-name-error" role="alert">
              {nameError}
            </p>
          )}
          <label className="au-check">
            <input type="checkbox" checked={finish.agree} onChange={(event) => setFinish({ ...finish, agree: event.target.checked })} />
            <span>I'm 18 or older and I agree to the Terms of Service and Privacy Notice.</span>
          </label>
          <button className="au-submit" type="submit" disabled={held}>
            {busy ? "Creating your account…" : "Create account"}
          </button>
        </form>
      )}
      {showPasskey && support === "ready" && (
        <button type="button" className="au-passkey" onClick={() => void startPasskey()} disabled={held}>
          <FaceMark />
          {pending === "passkey" ? "Waiting for this device…" : label}
        </button>
      )}
      {showPasskey && support === "none" && (
        <p className="au-alt-note" role="note">
          {googleInSafari
            ? faceIdStandaloneUnsupportedMessage()
            : "This browser can't use Face ID, a fingerprint, or a device passkey."}
        </p>
      )}
      <p className="au-or">or</p>
    </div>
  );
}
