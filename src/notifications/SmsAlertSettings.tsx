import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api";
import {
  DEFAULT_CONSENT_TEXT,
  emptySmsAlerts,
  formatPhoneDisplay,
  normalizePhoneE164,
  parseSmsAlerts,
  smsRouteMissing,
  smsStatusNote,
  type SmsAlertSettings,
} from "./smsAlerts";
import { smsAlertsApi } from "./smsAlertsApi";

const message = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback);

/**
 * Text message as an alert channel. Account notifications show this when `/api/features` says sms is on.
 * `/settings/notifications` always shows this opt-in so a signed-in member can review the consent language.
 * Saving a number never sends a text from this page.
 */
export default function SmsAlertSettings({ accountOn, disabled }: { accountOn: boolean; disabled: boolean }) {
  const [saved, setSaved] = useState<SmsAlertSettings>(emptySmsAlerts);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [optedIn, setOptedIn] = useState(false);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function apply(next: SmsAlertSettings) {
    setSaved(next);
    setPhone(formatPhoneDisplay(next.phone, next.phoneDisplay) || next.phone || "");
    setConsent(next.alertsOptedIn || !!next.consentAcceptedAt);
    setOptedIn(next.alertsOptedIn);
  }

  useEffect(() => {
    const controller = new AbortController();
    smsAlertsApi
      .get(controller.signal)
      .then((body) => {
        if (controller.signal.aborted) return;
        apply(parseSmsAlerts(body));
        setMissing(false);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        if (smsRouteMissing(reason)) {
          setMissing(true);
          return;
        }
        setError(message(reason, "Text alert settings could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, []);

  const locked = disabled || busy || !accountOn;
  const canEnable = consent && !!normalizePhoneE164(phone) && !saved.carrierOptedOut;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    const e164 = phone.trim() ? normalizePhoneE164(phone) : null;
    if (phone.trim() && !e164) {
      setError("Enter a mobile number with area code.");
      setNotice("");
      return;
    }
    if (optedIn && (!e164 || !consent)) {
      setError("Add a mobile number and agree to texts before turning text alerts on.");
      setNotice("");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = await smsAlertsApi.save({
        phone: e164 ?? "",
        alertsOptedIn: optedIn && !!e164 && consent,
        consentAccepted: consent,
      });
      const next = parseSmsAlerts(body);
      apply(next);
      setMissing(false);
      setNotice(next.alertsOptedIn ? "Saved. Text alerts are on." : "Saved. Text alerts are off.");
    } catch (reason) {
      if (smsRouteMissing(reason)) {
        setMissing(true);
        setError("Text alerts aren't connected on this server yet. Nothing was sent.");
      } else if (reason instanceof ApiError && reason.code === "bad_phone") {
        setError("Enter a mobile number with area code.");
      } else if (reason instanceof ApiError && (reason.code === "consent_required" || reason.code === "phone_required")) {
        setError("Add a mobile number and agree to texts before turning text alerts on.");
      } else if (reason instanceof ApiError && reason.code === "phone_taken") {
        setError("That mobile number is already used on another Stayblz account.");
      } else {
        setError(message(reason, "Text alert settings could not be saved."));
      }
    } finally {
      setBusy(false);
    }
  }

  async function optOut() {
    if (locked) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = parseSmsAlerts(await smsAlertsApi.optOut());
      apply(next);
      setNotice("Text alerts are off. Your mobile number is still saved.");
    } catch (reason) {
      setError(message(reason, "Text alerts could not be turned off."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel account-profile acct-section nt-sms-card" aria-labelledby="nt-sms">
      <h2 id="nt-sms">Text message</h2>
      <p className="nt-small">
        A text can bring you back to Stayblz when you're away. Each alert includes a link. See the{" "}
        <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms of Service</Link>.
      </p>
      {!ready && <p role="status">Loading text alerts…</p>}
      {ready && missing && (
        <p className="nt-small" role="status">
          Text alerts aren't connected on this server yet. You can still fill this in; nothing is sent from this page.
        </p>
      )}
      {ready && !missing && (
        <p className="nt-sms-status" role="status">
          {smsStatusNote(saved)}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="nt-notice" role="status">
          {notice}
        </p>
      )}
      {ready && (
        <form className="nt-sms" onSubmit={(event) => void save(event)}>
          <label className="nt-sms-field">
            Mobile number
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={30}
              value={phone}
              disabled={locked}
              placeholder="(859) 555-0199"
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
          {saved.phone && <p className="nt-small">Saved as {formatPhoneDisplay(saved.phone, saved.phoneDisplay)}.</p>}
          <label className="acct-toggle">
            <input
              type="checkbox"
              checked={consent}
              disabled={locked}
              onChange={(event) => {
                const next = event.target.checked;
                setConsent(next);
                if (!next) setOptedIn(false);
              }}
            />
            <span>
              {DEFAULT_CONSENT_TEXT}
              <small>
                Stayblz texts this number only after you agree. You can turn texts off here at any time.{" "}
                <Link to="/privacy">Privacy Policy</Link>
                {" · "}
                <Link to="/terms">Terms of Service</Link>
              </small>
            </span>
          </label>
          <label className="acct-toggle">
            <input
              type="checkbox"
              checked={optedIn}
              disabled={locked || !canEnable}
              onChange={(event) => setOptedIn(event.target.checked)}
            />
            <span>
              Text alerts
              <small>
                {canEnable
                  ? "On: racing and other alerts can also arrive by text, with a link back into Stayblz."
                  : saved.carrierOptedOut
                    ? "Reply START to the Stayblz text before turning alerts back on."
                    : "Add your number and agree to texts first."}
              </small>
            </span>
          </label>
          <div className="nt-actions nt-sms-save">
            <button type="submit" className="btn btn-primary" disabled={locked}>
              {busy ? "Saving…" : "Save text alerts"}
            </button>
            {saved.alertsOptedIn && (
              <button type="button" className="btn btn-quiet" disabled={locked} onClick={() => void optOut()}>
                Turn off text alerts
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
