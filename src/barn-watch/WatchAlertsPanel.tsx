import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useFeatures } from "../features/flags";
import { getWatchAlerts, saveWatchAlerts } from "./api";
import type { WatchAlerts } from "./types";

const EMPTY: WatchAlerts = { inApp: true, sms: false, email: false, call: false };

export default function WatchAlertsPanel({ barnId }: { barnId: string }) {
  const flags = useFeatures();
  const [alerts, setAlerts] = useState<WatchAlerts>(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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

  return (
    <section className="gx-glass bw-panel" aria-labelledby="bw-alerts-title">
      <h2 id="bw-alerts-title">Alerts</h2>
      <p className="bw-muted">Choose how Stayblz tells you when something needs a look on Barn Watch.</p>
      <p className="bw-muted">Text, email, and phone call alerts need the barn's messaging set up.</p>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      <div className="bw-toggles">
        {(
          [
            ["inApp", "In-app"],
            ["sms", "Text"],
            ["email", "Email"],
            ["call", "Phone call"],
          ] as const
        )
          .filter(([key]) => key !== "call" || flags.barnWatchCalls)
          .map(([key, label]) => (
          <label key={key} className="bw-toggle">
            <input type="checkbox" checked={alerts[key]} disabled={saving} onChange={() => void toggle(key)} />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}
