import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { raceWatch, watchHorseName } from "../components/overview/raceWatch";
import { useFeatureGate } from "../features/flags";
import { useNotifications } from "../notifications/NotificationsContext";
import {
  alertRefId,
  promptAllowed,
  pushPermissionDenied,
  rememberPromptDismissed,
  rememberSignupAsked,
  signupPromptDue,
} from "./alertContract";
import { alertsApi } from "./alertsApi";
import { offerPushPrompt, onPushPrompt, PROMPT_BENEFIT, promptTitle, type PushPromptRequest } from "./alertPrompt";
import "./alert-settings.css";

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

/** Records ?ref=alert:<id> once per page load. Does not ask for push permission. */
export function AlertOpenTracker() {
  const flags = useFeatureGate().flags;
  const { user } = useAuth();
  const location = useLocation();
  useEffect(() => {
    if (!flags.alertSettings || !user) return;
    const ref = new URLSearchParams(location.search).get("ref");
    const id = alertRefId(ref);
    if (!id || !ref) return;
    const key = `stayblz.alerts.opened.${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* Still record the open. */
    }
    void alertsApi.opened(id, ref);
  }, [flags.alertSettings, location.search, user]);
  return null;
}

/** Contextual push prompt. Hidden until a follow, a followed horse's entry, Getting Started, signup day, or ?enable=push asks for it. */
export function PushOptInPrompt() {
  const features = useFeatureGate();
  const flags = features.flags;
  const { user } = useAuth();
  const n = useNotifications();
  const [request, setRequest] = useState<PushPromptRequest | null>(null);
  const [fallback, setFallback] = useState(false);
  const [note, setNote] = useState("");
  const pending = useRef<PushPromptRequest | null>(null);

  function canAsk(next: PushPromptRequest) {
    if (!flags.alertSettings || n.pushState === "on" || pushPermissionDenied()) return false;
    if (next.reason === "enable-push") return true;
    return promptAllowed();
  }

  useEffect(() => {
    return onPushPrompt((next) => {
      if (!features.ready) {
        pending.current = next;
        return;
      }
      if (!canAsk(next)) return;
      setFallback(false);
      setNote("");
      setRequest(next);
      void alertsApi.promptEvent(next.reason);
    });
  }, [features.ready, flags.alertSettings, n.pushState, n.permission]);

  useEffect(() => {
    const next = pending.current;
    if (!next || !features.ready) return;
    pending.current = null;
    if (!canAsk(next)) return;
    setRequest(next);
  }, [features.ready, flags.alertSettings, n.pushState, n.permission]);

  useEffect(() => {
    if (!flags.alertSettings || n.pushState === "on" || !signupPromptDue() || !promptAllowed()) return;
    rememberSignupAsked();
    setRequest({ reason: "signup" });
  }, [flags.alertSettings, n.pushState, n.permission]);

  useEffect(() => {
    if (!features.ready || !flags.alertSettings || !user || n.pushState === "on" || !promptAllowed()) return;
    const controller = new AbortController();
    raceWatch(controller.signal)
      .then((body) => {
        const entered = body.horses?.find((horse) => horse.race?.nextEntry);
        const entry = entered?.race?.nextEntry;
        const horseName = entered ? (flags.uxPolish1222 ? watchHorseName(entered) : entered.name) : "";
        if (!entered || !entry || !promptAllowed() || (flags.uxPolish1222 && !horseName)) return;
        const key = `stayblz.alerts.entryAsked.${entered.key}.${entry.date ?? ""}.${entry.raceNumber ?? ""}`;
        try {
          if (sessionStorage.getItem(key)) return;
          sessionStorage.setItem(key, "1");
        } catch {
          /* Ask once for this visit even if storage is blocked. */
        }
        offerPushPrompt({ reason: "entry", horseName });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [features.ready, flags.alertSettings, flags.uxPolish1222, user, n.pushState, n.permission]);

  if (!request) return null;

  async function turnOnPush() {
    try {
      const answer = await n.enable();
      if (answer === "granted") {
        await alertsApi.pushOptIn(request?.reason ?? "prompt").catch(() => undefined);
        setRequest(null);
        return;
      }
      if (answer === "denied" || pushPermissionDenied()) {
        rememberPromptDismissed();
        setRequest(null);
        return;
      }
      setFallback(true);
      setNote("Push stayed off. Email can still send these alerts.");
    } catch (reason) {
      setFallback(true);
      setNote(reason instanceof Error ? reason.message : "Push stayed off. Email can still send these alerts.");
    }
  }

  async function turnOnEmail() {
    try {
      await api.patch("/api/my-racing/preferences", { email_enabled: true });
      setNote("Email alerts are on.");
      rememberPromptDismissed();
      setRequest(null);
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "Email alerts didn't turn on.");
    }
  }

  function dismiss() {
    rememberPromptDismissed();
    setRequest(null);
  }

  return (
    <>
      <button type="button" className="as-backdrop" aria-label="Maybe later" onClick={dismiss} />
      <div className="as-prompt" role="dialog" aria-modal="true" aria-labelledby="as-prompt-title">
        <h2 id="as-prompt-title">{promptTitle(request)}</h2>
        <p className="as-benefit">{PROMPT_BENEFIT}</p>
        {note && <p role="status">{note}</p>}
        <div className="as-actions">
          {!fallback && (
            <button type="button" className="as-turnon" onClick={() => void turnOnPush()}>
              <BellIcon />
              Turn on alerts
            </button>
          )}
          {fallback && (
            <button type="button" className="as-turnon" onClick={() => void turnOnEmail()}>
              Use email instead
            </button>
          )}
          <button type="button" className="as-later" onClick={dismiss}>
            Maybe later
          </button>
        </div>
        {fallback && <p className="as-hint">Text alerts need a verified phone. That check is coming soon.</p>}
      </div>
    </>
  );
}
