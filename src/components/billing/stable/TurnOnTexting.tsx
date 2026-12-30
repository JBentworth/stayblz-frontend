import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import {
  SMS_TEXTING_COPY,
  billingMethodsReturnHref,
  friendlySmsError,
  smsSelfServeApi,
  textingIsOn,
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
      setError(friendlySmsError(reason, "Texting couldn't be loaded."));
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

function TextingSwitch({
  on,
  busy,
  disabled,
  onToggle,
}: {
  on: boolean;
  busy: boolean;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="sms-self-switch"
      role="switch"
      aria-checked={on}
      aria-label="Turn on texting"
      disabled={busy || disabled}
      onClick={() => onToggle(!on)}
    >
      <span className="sms-self-switch-track" aria-hidden="true">
        <span className="sms-self-switch-knob" />
      </span>
      <span>{busy ? (on ? "Turning off…" : "Turning on…") : on ? "Texting is on" : "Turn on texting"}</span>
    </button>
  );
}

export default function TurnOnTexting({
  stableId,
  role,
  status,
  onChanged,
  compact = false,
}: {
  stableId: string;
  role: string;
  status: SmsSelfServeStatus | null;
  onChanged: (next: SmsSelfServeStatus) => void;
  compact?: boolean;
}) {
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owner = role === "owner";
  const manager = role === "manager";
  if (!owner && !manager) return null;
  if (textingIsOn(status)) return null;

  const needsCard = !!status?.missing.includes("payment_method");
  const returnTo = `${location.pathname}${location.search}`;
  const methodsHref = billingMethodsReturnHref(status?.billingMethodsPath ?? "/billing/methods", returnTo);

  async function turnOn() {
    if (!owner || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await smsSelfServeApi(stableId).provision({
        accepted: true,
        termsVersion: status?.termsVersion ?? "2026-12-17",
      });
      onChanged(next);
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "PAYMENT_METHOD_REQUIRED") {
        window.location.assign(methodsHref);
        return;
      }
      setError(friendlySmsError(reason, "Texting couldn't be turned on."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`sms-self gx-glass${compact ? " is-compact" : ""}`} aria-labelledby="sms-self-h">
      <p className="sms-self-kicker">Texting</p>
      <h2 id="sms-self-h">Turn on texting</h2>
      {!compact && <p>{SMS_TEXTING_COPY}</p>}
      {compact && (
        <p>
          Text invoices from Stayblz numbers. Full details are in <Link to="/workspace/billing/settings">Settings</Link>.
        </p>
      )}
      {manager && !owner ? (
        <p>The owner needs to turn on texting.</p>
      ) : (
        <>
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
              <TextingSwitch on={false} busy={busy} onToggle={() => void turnOn()} />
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
  if (!textingIsOn(status)) {
    return <TurnOnTexting stableId={stableId} role={role} status={status} onChanged={onChanged} />;
  }
  const owner = role === "owner";
  return (
    <section className="sms-self gx-glass" aria-labelledby="sms-settings-h">
      <p className="sms-self-kicker">Texting</p>
      <h2 id="sms-settings-h">Texting</h2>
      <p>{SMS_TEXTING_COPY}</p>
      {error && (
        <p className="bl-invoice-banner is-error" role="alert">
          {error}
        </p>
      )}
      {owner && status?.mode !== "dedicated" ? (
        <TextingSwitch
          on
          busy={busy}
          onToggle={() => {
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
                setError(friendlySmsError(reason, "Texting couldn't be turned off."));
              } finally {
                setBusy(false);
              }
            })();
          }}
        />
      ) : (
        <p>Texting is on.</p>
      )}
    </section>
  );
}
