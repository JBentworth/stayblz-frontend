import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { horseNameMissing, raceWatch } from "../components/overview/raceWatch";
import { useFeatureGate } from "../features/flags";
import { afterShellBadgeIdle } from "../shellIdle";
import { useNotifications } from "../notifications/NotificationsContext";
import {
  alertRefId,
  promptAllowed,
  promptGapOpen,
  pushPermissionDenied,
  rememberPromptDismissed,
  rememberSignupAsked,
  signupPromptDue,
} from "./alertContract";
import { alertsApi } from "./alertsApi";
import { markShellPrompt, rememberShellPromptDismissed, shellPromptDismissed } from "../notifications/promptSlot";
import { offerPushPrompt, onPushPrompt, PROMPT_BENEFIT, promptTitle, sheetHorseName, type PushPromptRequest } from "./alertPrompt";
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
  const pushFirst = flags.alertPromptPushFirst1223;
  const { user } = useAuth();
  const n = useNotifications();
  const [request, setRequest] = useState<PushPromptRequest | null>(null);
  const [fallback, setFallback] = useState(false);
  const [note, setNote] = useState("");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const pending = useRef<PushPromptRequest | null>(null);
  const blocked = n.permission === "denied" || pushPermissionDenied();
  const pushOff = fallback || blocked;

  function canAsk(next: PushPromptRequest) {
    if (shellPromptDismissed()) return false;
    if (!flags.alertSettings || n.pushState === "on") return false;
    if (!pushFirst && pushPermissionDenied()) return false;
    if (next.reason === "enable-push") return pushFirst ? promptGapOpen() : true;
    return pushFirst ? promptGapOpen() : promptAllowed();
  }

  useEffect(() => {
    return onPushPrompt((next) => {
      if (!features.ready) {
        pending.current = next;
        return;
      }
      if (!canAsk(next)) return;
      setFallback(pushFirst && blocked);
      setNote(pushFirst && blocked ? "Notifications are blocked. Open this browser’s site settings, allow notifications for Stayblz, then tap Allow notifications." : "");
      setRequest(next);
      void alertsApi.promptEvent(next.reason);
    });
  }, [features.ready, flags.alertSettings, pushFirst, n.pushState, n.permission]);

  useEffect(() => {
    const next = pending.current;
    if (!next || !features.ready) return;
    pending.current = null;
    if (!canAsk(next)) return;
    setFallback(pushFirst && blocked);
    setNote(pushFirst && blocked ? "Notifications are blocked. Open this browser’s site settings, allow notifications for Stayblz, then tap Allow notifications." : "");
    setRequest(next);
  }, [features.ready, flags.alertSettings, pushFirst, n.pushState, n.permission]);

  useEffect(() => {
    if (!flags.alertSettings || n.pushState === "on" || !signupPromptDue()) return;
    if (pushFirst ? !promptGapOpen() : !promptAllowed()) return;
    rememberSignupAsked();
    setFallback(pushFirst && blocked);
    setRequest({ reason: "signup" });
  }, [flags.alertSettings, pushFirst, n.pushState, n.permission]);

  useEffect(() => {
    if (!features.ready || !flags.alertSettings || !user || n.pushState === "on") return;
    if (pushFirst ? !promptGapOpen() : !promptAllowed()) return;
    const controller = new AbortController();
    const stopIdle = afterShellBadgeIdle(() => {
      if (controller.signal.aborted) return;
      raceWatch(controller.signal, false, true)
        .then((body) => {
          const entered = body.horses?.find((horse) => horse.race?.nextEntry);
          const entry = entered?.race?.nextEntry;
          const horseName = pushFirst ? sheetHorseName(entered?.raceData?.name, entered?.name) : (entered?.name ?? "");
          if (!entered || !entry || (pushFirst ? !promptGapOpen() : !promptAllowed()) || (flags.uxPolish1222 && horseNameMissing(entered.name))) return;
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
    });
    return () => {
      stopIdle();
      controller.abort();
    };
  }, [features.ready, flags.alertSettings, flags.uxPolish1222, pushFirst, user, n.pushState, n.permission]);

  useLayoutEffect(() => {
    const find = () => {
      const next = document.getElementById("shell-note-slot");
      setSlot((current) => (current === next ? current : next));
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Keep this effect above the early return. When the prompt opens, `request` flips
  // from null to a value; a hook after `return null` changes the hook count and
  // throws React #310, which blanks Claim Game and other signed-in pages.
  useEffect(() => {
    if (!request) {
      delete document.body.dataset.pushPrompt;
      markShellPrompt(false);
      return;
    }
    document.body.dataset.pushPrompt = "1";
    markShellPrompt(true);
    window.dispatchEvent(new Event("stayblz-push-prompt"));
    return () => {
      delete document.body.dataset.pushPrompt;
      markShellPrompt(false);
      window.dispatchEvent(new Event("stayblz-push-prompt"));
    };
  }, [request]);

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
        if (pushFirst) {
          setFallback(true);
          setNote("Notifications are blocked. Open this browser’s site settings, allow notifications for Stayblz, then tap Allow notifications.");
          return;
        }
        rememberPromptDismissed();
        setRequest(null);
        return;
      }
      setFallback(true);
      setNote(pushFirst ? "Push is still off. Tap Allow notifications to try again." : "Push stayed off. Email can still send these alerts.");
    } catch (reason) {
      setFallback(true);
      setNote(
        pushFirst
          ? reason instanceof Error
            ? reason.message
            : "Push is still off. Tap Allow notifications to try again."
          : reason instanceof Error
            ? reason.message
            : "Push stayed off. Email can still send these alerts.",
      );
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
    rememberShellPromptDismissed();
    setRequest(null);
  }

  const titleRequest = pushFirst ? { ...request, horseName: sheetHorseName(request.horseName) } : request;
  const inSlot = !!slot;
  const prompt = (
    <div
      className={`as-prompt${inSlot ? " is-in-slot" : ""}`}
      role="dialog"
      aria-modal={inSlot ? undefined : true}
      aria-labelledby="as-prompt-title"
    >
      <h2 id="as-prompt-title">{promptTitle(titleRequest)}</h2>
      <p className="as-benefit">{PROMPT_BENEFIT}</p>
      {note && <p role="status">{note}</p>}
      <div className="as-actions">
        {pushFirst ? (
          <>
            <button type="button" className="as-turnon" onClick={() => void turnOnPush()}>
              <BellIcon />
              {pushOff ? "Allow notifications" : "Turn on push alerts"}
            </button>
            <button type="button" className="as-email" onClick={() => void turnOnEmail()}>
              Also email me
            </button>
          </>
        ) : (
          <>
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
          </>
        )}
        <button type="button" className="as-later" onClick={dismiss}>
          Maybe later
        </button>
      </div>
      {!pushFirst && fallback && <p className="as-hint">Text alerts need a verified phone. That check is coming soon.</p>}
    </div>
  );

  if (slot) return createPortal(prompt, slot);

  return (
    <>
      <button type="button" className="as-backdrop" aria-label="Maybe later" onClick={dismiss} />
      {prompt}
    </>
  );
}
