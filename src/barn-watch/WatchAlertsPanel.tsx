import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useConfirm } from "../components/ui/Confirm";
import { useFeatures } from "../features/flags";
import { getWatchAlerts, saveWatchAlerts, sendWatchTestAlert } from "./api";
import type { WatchTestChannelResult } from "./parse";
import type { WatchAlerts } from "./types";

const EMPTY: WatchAlerts = { inApp: true, sms: true, email: true, call: true };

const CHANNELS = [
  ["inApp", "In-app"],
  ["sms", "Text"],
  ["email", "Email"],
  ["call", "Phone call"],
] as const;

export default function WatchAlertsPanel({ barnId, owner = false }: { barnId: string; owner?: boolean }) {
  const flags = useFeatures();
  const confirm = useConfirm();
  const [alerts, setAlerts] = useState<WatchAlerts>(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<WatchTestChannelResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void getWatchAlerts(barnId, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setAlerts(next);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof ApiError ? caught.message : "Alert settings could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId]);

  const toggle = async (key: keyof WatchAlerts) => {
    const next = { ...alerts, [key]: !alerts[key] };
    setAlerts(next);
    setSaving(true);
    setError("");
    try {
      setAlerts(await saveWatchAlerts(barnId, next));
    } catch (caught) {
      setAlerts(alerts);
      setError(caught instanceof ApiError ? caught.message : "Alert settings could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    const ok = await confirm({
      title: "Send a test alert?",
      message: "This sends a TEST alert to you by push, text and phone call.",
      confirmLabel: "Send test alert",
    });
    if (!ok) return;
    setTesting(true);
    setError("");
    setTestResult(null);
    try {
      setTestResult(await sendWatchTestAlert(barnId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The test alert could not be sent.");
    } finally {
      setTesting(false);
    }
  };

  const visible = CHANNELS.filter(([key]) => key !== "call" || flags.barnWatchCalls);
  const textReady = flags.sms;
  const callReady = flags.barnWatchCalls;

  return (
    <section className="gx-glass bw-panel" aria-labelledby="bw-alerts-title">
      <h2 id="bw-alerts-title">Alerts</h2>
      <p className="bw-muted">Choose how Stayblz tells you when something needs a look on Barn Watch. Each channel starts on. Turn any of them off.</p>
      <p className="bw-muted">
        Text alerts are {textReady ? "available" : "not available"} on Stayblz. Phone call alerts are {callReady ? "available" : "not available"}.
      </p>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      <div className="bw-toggles">
        {visible.map(([key, label]) => (
          <label key={key} className="bw-toggle">
            <input type="checkbox" checked={alerts[key]} disabled={saving} onChange={() => void toggle(key)} />
            <span>
              {label}
              <span className="bw-toggle-state">{alerts[key] ? "On" : "Off"}</span>
            </span>
          </label>
        ))}
      </div>
      {owner ? (
        <div className="bw-test-alert">
          <button type="button" className="bw-btn" disabled={testing} onClick={() => void sendTest()}>
            {testing ? "Sending test…" : "Send test alert"}
          </button>
          {testResult ? (
            <ul className="bw-test-results" aria-live="polite">
              <li>{testResult.push}</li>
              <li>{testResult.sms}</li>
              <li>{testResult.call}</li>
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
