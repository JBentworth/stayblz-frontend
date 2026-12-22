import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useFeatureGate } from "../features/flags";
import { useNotifications } from "../notifications/NotificationsContext";
import {
  alertRefId,
  promptAllowed,
  rememberPromptDismissed,
  rememberSignupAsked,
  signupPromptDue,
} from "./alertContract";
import { alertsApi } from "./alertsApi";
import { onPushPrompt, promptTitle, type PushPromptRequest } from "./alertPrompt";
import "./alert-settings.css";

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
    void alertsApi.opened(id, ref).catch(() => undefined);
  }, [flags.alertSettings, location.search, user]);
  return null;
}

/** Contextual push prompt. Hidden until a follow, Getting Started, signup day, or ?enable=push asks for it. */
export function PushOptInPrompt() {
  const features = useFeatureGate();
  const flags = features.flags;
  const n = useNotifications();
  const [request, setRequest] = useState<PushPromptRequest | null>(null);
  const [fallback, setFallback] = useState(false);
  const [note, setNote] = useState("");
  const pending = useRef<PushPromptRequest | null>(null);

  useEffect(() => {
    return onPushPrompt((next) => {
      if (!features.ready) {
        pending.current = next;
        return;
      }
      if (!flags.alertSettings || n.pushState === "on") return;
      if (next.reason !== "enable-push" && !promptAllowed()) return;
      setFallback(false);
      setNote("");
      setRequest(next);
      void alertsApi.promptEvent(next.reason).catch(() => undefined);
    });
  }, [features.ready, flags.alertSettings, n.pushState]);

  useEffect(() => {
    const next = pending.current;
    if (!next || !features.ready) return;
    pending.current = null;
    if (!flags.alertSettings || n.pushState === "on") return;
    if (next.reason !== "enable-push" && !promptAllowed()) return;
    setRequest(next);
  }, [features.ready, flags.alertSettings, n.pushState]);

  useEffect(() => {
    if (!flags.alertSettings || n.pushState === "on" || !signupPromptDue() || !promptAllowed()) return;
    rememberSignupAsked();
    setRequest({ reason: "signup" });
  }, [flags.alertSettings, n.pushState]);

  if (!request) return null;

  async function turnOnPush() {
    try {
      const answer = await n.enable();
      if (answer === "granted") {
        await alertsApi.pushOptIn(request?.reason ?? "prompt").catch(() => undefined);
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
      <button type="button" className="as-backdrop" aria-label="Dismiss alert prompt" onClick={dismiss} />
      <div className="as-prompt" role="dialog" aria-modal="true" aria-labelledby="as-prompt-title">
        <h2 id="as-prompt-title">{promptTitle(request)}</h2>
        <p className="as-hint">Stayblz can tell you on this device. You can change this later in alert settings.</p>
        {note && <p role="status">{note}</p>}
        <div className="as-actions">
          {!fallback && (
            <button type="button" className="btn btn-primary" onClick={() => void turnOnPush()}>
              Turn on push
            </button>
          )}
          {fallback && (
            <button type="button" className="btn btn-primary" onClick={() => void turnOnEmail()}>
              Use email instead
            </button>
          )}
          <button type="button" className="as-later" onClick={dismiss}>
            Not now
          </button>
        </div>
        {fallback && <p className="as-hint">Text alerts need a verified phone. That check is coming soon.</p>}
      </div>
    </>
  );
}
