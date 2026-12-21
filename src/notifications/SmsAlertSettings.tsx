import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api";
import {
  emptySmsAlerts,
  formatPhoneDisplay,
  normalizePhoneE164,
  parseSmsAlerts,
  smsRouteMissing,
  type SmsAlertSettings,
} from "./smsAlerts";
import { smsAlertsApi } from "./smsAlertsApi";

const message = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback);

/**
 * Text message as an alert channel. Shown only when `/api/features` says sms is on.
 * Saving a number never sends a text from this page.
 */
export default function SmsAlertSettings({ accountOn, disabled }: { accountOn: boolean; disabled: boolean }) {
  const [saved, setSaved] = useState<SmsAlertSettings>(emptySmsAlerts);
  const [phone, setPhone] = useState("");
  const [optedIn, setOptedIn] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [types, setTypes] = useState(emptySmsAlerts().types);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    smsAlertsApi
      .get(controller.signal)
      .then((body) => {
        if (controller.signal.aborted) return;
        const next = parseSmsAlerts(body);
        setSaved(next);
        setPhone(formatPhoneDisplay(next.phone, next.phoneDisplay) || next.phone || "");
        setOptedIn(next.optedIn);
        setEnabled(next.enabled);
        setTypes(next.types);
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
  const canEnable = optedIn && !!normalizePhoneE164(phone);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    const e164 = phone.trim() ? normalizePhoneE164(phone) : null;
    if (phone.trim() && !e164) {
      setError("Enter a mobile number with area code.");
      setNotice("");
      return;
    }
    if (enabled && (!e164 || !optedIn)) {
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
        optedIn,
        enabled: enabled && !!e164 && optedIn,
        types: Object.fromEntries(types.map((item) => [item.key, item.enabled])),
      });
      const next = parseSmsAlerts(body);
      setSaved(next);
      setPhone(formatPhoneDisplay(next.phone, next.phoneDisplay) || next.phone || "");
      setOptedIn(next.optedIn);
      setEnabled(next.enabled);
      setTypes(next.types);
      setMissing(false);
      setNotice(next.enabled ? "Text alerts are on. Each text includes a link back to Stayblz." : "Text alert settings saved.");
    } catch (reason) {
      if (smsRouteMissing(reason)) {
        setMissing(true);
        setError("Text alerts aren't connected on this server yet. Nothing was sent.");
      } else if (reason instanceof ApiError && reason.code === "bad_phone") {
        setError("Enter a mobile number with area code.");
      } else if (reason instanceof ApiError && reason.code === "sms_opt_in_required") {
        setError("Add a mobile number and agree to texts before turning text alerts on.");
      } else {
        setError(message(reason, "Text alert settings could not be saved."));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel account-profile acct-section" aria-labelledby="nt-sms">
      <h2 id="nt-sms">Text message</h2>
      <p className="nt-small">
        A text can bring you back to Stayblz when you're away. Each alert includes a link. Message and data rates may
        apply. Reply STOP to opt out. See the <Link to="/privacy">Privacy Notice</Link>.
      </p>
      {!ready && <p role="status">Loading text alerts…</p>}
      {ready && missing && (
        <p className="nt-small" role="status">
          Text alerts aren't connected on this server yet. You can still fill this in; nothing is sent from this page.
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
          {saved.phone && (
            <p className="nt-small">Saved as {formatPhoneDisplay(saved.phone, saved.phoneDisplay)}.</p>
          )}
          <label className="acct-toggle">
            <input
              type="checkbox"
              checked={optedIn}
              disabled={locked}
              onChange={(event) => {
                const next = event.target.checked;
                setOptedIn(next);
                if (!next) setEnabled(false);
              }}
            />
            <span>
              I agree to receive Stayblz text alerts
              <small>Stayblz texts this number only after you agree. You can turn texts off here at any time.</small>
            </span>
          </label>
          <label className="acct-toggle">
            <input
              type="checkbox"
              checked={enabled}
              disabled={locked || !canEnable}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            <span>
              Text alerts
              <small>
                {canEnable
                  ? "On: chosen alerts can also arrive by text, with a link back into Stayblz."
                  : "Add your number and agree to texts first."}
              </small>
            </span>
          </label>
          <fieldset className="nt-fieldset nt-sms-types" disabled={locked || !enabled}>
            <legend>Which alerts can arrive by text</legend>
            {types.map((item) => (
              <label className="acct-toggle" key={item.key}>
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={(event) =>
                    setTypes((current) =>
                      current.map((row) => (row.key === item.key ? { ...row, enabled: event.target.checked } : row)),
                    )
                  }
                />
                <span>
                  {item.label}
                  {item.description ? <small>{item.description}</small> : null}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="nt-actions">
            <button type="submit" className="btn btn-primary" disabled={locked}>
              {busy ? "Saving…" : "Save text alerts"}
            </button>
          </div>
        </form>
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
    </section>
  );
}
