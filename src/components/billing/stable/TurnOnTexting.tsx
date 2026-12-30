import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import { formatPhoneDisplay } from "../../../notifications/smsAlerts";
import {
  SMS_SELF_SERVE_CONSENT,
  billingMethodsReturnHref,
  cleanAreaCode,
  monthlyFeeLabel,
  perTextLabel,
  smsSelfServeApi,
  type SmsSelfServeStatus,
} from "./smsSelfServeApi";
import "./sms-self-serve.css";

export function useSmsSelfServe(stableId: string, enabled: boolean) {
  const [status, setStatus] = useState<SmsSelfServeStatus | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(!enabled);

  async function reload() {
    if (!enabled || !stableId) {
      setStatus(null);
      setReady(true);
      return null;
    }
    try {
      const next = await smsSelfServeApi(stableId).status();
      setStatus(next);
      setError("");
      setReady(true);
      return next;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Texting couldn't be loaded.");
      setReady(true);
      return null;
    }
  }

  useEffect(() => {
    setReady(!enabled);
    void reload();
    // Reload when the barn or the flag changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableId, enabled]);

  return { status, error, ready, reload, setStatus };
}

export default function TurnOnTexting({
  stableId,
  role,
  status,
  onChanged,
}: {
  stableId: string;
  role: string;
  status: SmsSelfServeStatus | null;
  onChanged: (next: SmsSelfServeStatus) => void;
}) {
  const location = useLocation();
  const [areaCode, setAreaCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owner = role === "owner";
  const manager = role === "manager";
  if (!owner && !manager) return null;
  if (status?.hasNumber) {
    return (
      <section className="sms-self gx-glass" aria-labelledby="sms-self-on-h">
        <p className="sms-self-kicker">Texting</p>
        <h2 id="sms-self-on-h">Texting is on</h2>
        <p className="sms-self-number">{formatPhoneDisplay(status.from)}</p>
        <p>
          {monthlyFeeLabel(status.monthlyFeeCents)} a month, plus {perTextLabel(status.priceCentsPerSegment)} per text.
        </p>
      </section>
    );
  }

  const monthly = monthlyFeeLabel(status?.monthlyFeeCents ?? 500);
  const perText = perTextLabel(status?.priceCentsPerSegment ?? 5);
  const needsCard = !!status?.missing.includes("payment_method");
  const needsConsent = !status?.hasConsent;
  const returnTo = `${location.pathname}${location.search}`;
  const methodsHref = billingMethodsReturnHref(status?.billingMethodsPath ?? "/billing/methods", returnTo);

  async function turnOn() {
    if (!owner || busy) return;
    const code = cleanAreaCode(areaCode);
    if (code === null) {
      setError("Enter a 3-digit US area code, or leave it blank for any US local number.");
      return;
    }
    if (needsConsent && !consent) {
      setError("Agree to the texting terms to turn this on.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await smsSelfServeApi(stableId).provision({
        accepted: true,
        termsVersion: status?.termsVersion ?? "2026-12-17",
        ...(code ? { areaCode: code } : {}),
      });
      onChanged(next);
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "PAYMENT_METHOD_REQUIRED") {
        window.location.assign(methodsHref);
        return;
      }
      setError(reason instanceof Error ? reason.message : "Texting couldn't be turned on.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sms-self gx-glass" aria-labelledby="sms-self-h">
      <p className="sms-self-kicker">Texting</p>
      <h2 id="sms-self-h">Turn on texting</h2>
      <p>
        Your barn gets its own number for {monthly} a month, plus {perText} per text.
      </p>
      {manager && !owner ? (
        <p>The owner needs to turn on texting for this barn.</p>
      ) : (
        <>
          <label className="sms-self-area">
            <span>Area code (optional)</span>
            <input
              inputMode="numeric"
              autoComplete="tel-area-code"
              maxLength={3}
              value={areaCode}
              onChange={(event) => setAreaCode(event.target.value.replace(/\D/g, "").slice(0, 3))}
              aria-label="Area code (optional)"
            />
          </label>
          <label className="sms-self-consent">
            <input
              type="checkbox"
              checked={status?.hasConsent || consent}
              disabled={!!status?.hasConsent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span>{SMS_SELF_SERVE_CONSENT}</span>
          </label>
          {error && (
            <p className="bl-invoice-banner is-error" role="alert">
              {error}
            </p>
          )}
          <div className="sms-self-actions">
            {needsCard ? (
              <Link className="btn btn-primary" to={methodsHref}>
                Add a card
              </Link>
            ) : (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void turnOn()}>
                {busy ? "Turning on…" : "Turn on texting"}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function TextingSettings({
  stableId,
  role,
  status,
  onChanged,
}: {
  stableId: string;
  role: string;
  status: SmsSelfServeStatus | null;
  onChanged: (next: SmsSelfServeStatus) => void;
}) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (role !== "owner" && role !== "manager") return null;
  if (!status?.hasNumber) {
    return <TurnOnTexting stableId={stableId} role={role} status={status} onChanged={onChanged} />;
  }
  return (
    <section className="sms-self gx-glass" aria-labelledby="sms-settings-h">
      <p className="sms-self-kicker">Texting</p>
      <h2 id="sms-settings-h">Texting</h2>
      <p className="sms-self-number">{formatPhoneDisplay(status.from)}</p>
      <p>
        {monthlyFeeLabel(status.monthlyFeeCents)} a month, plus {perTextLabel(status.priceCentsPerSegment)} per text.
      </p>
      {error && (
        <p className="bl-invoice-banner is-error" role="alert">
          {error}
        </p>
      )}
      {role === "owner" && (
        <button
          type="button"
          className="sms-self-off"
          disabled={busy}
          onClick={() => {
            void (async () => {
              const ok = await confirm({
                title: "Turn off texting?",
                message: "Clients will not get invoice texts until you turn it on again.",
                confirmLabel: "Turn off texting",
                tone: "danger",
              });
              if (!ok) return;
              setBusy(true);
              setError("");
              try {
                onChanged(await smsSelfServeApi(stableId).turnOff());
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Texting couldn't be turned off.");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          {busy ? "Turning off…" : "Turn off texting"}
        </button>
      )}
    </section>
  );
}
