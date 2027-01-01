import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useFeatureGate } from "../features/flags";
import { useNotifications } from "../notifications/NotificationsContext";
import type { AlertLevel } from "../notifications/notifyApi";
import {
  ALERT_CATEGORIES,
  DEFAULT_PREFS,
  alertDefaultsPending,
  rememberAlertDefaults,
  type AlertCategoryKey,
  type AlertPrefs,
} from "./alertContract";
import { alertsApi } from "./alertsApi";
import { EMAIL_UNCONFIGURED_NOTE, emailSendingConfigured } from "./emailSending";
import "./alert-settings.css";

const ZONES = ["America/Denver", "America/Los_Angeles", "America/Chicago", "America/New_York", "UTC"];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function hourLabel(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return `${shown}:00 ${suffix}`;
}

function Toggle({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" className="as-toggle" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="as-knob" aria-hidden="true" />
    </button>
  );
}

/** Racing alert categories, email, quiet hours, and the daily push cap. Push itself lives on the shared device card. */
export default function AlertSettingsSections({
  onNotice,
  onError,
}: {
  onNotice: (text: string) => void;
  onError: (text: string) => void;
}) {
  const features = useFeatureGate();
  const flags = features.flags;
  const n = useNotifications();
  const [prefs, setPrefs] = useState<AlertPrefs | null>(null);
  const [levels, setLevels] = useState<Record<string, boolean>>({});
  const [localLevels, setLocalLevels] = useState<Record<string, boolean>>({});
  const [emailOn, setEmailOn] = useState(false);
  const [emailReady, setEmailReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const appliedDefaults = useRef(false);
  const defaultsPending = useRef(alertDefaultsPending());

  useEffect(() => {
    const controller = new AbortController();
    alertsApi
      .prefs(controller.signal)
      .then((body) => {
        const next = body.prefs ?? DEFAULT_PREFS;
        if (emailSendingConfigured(body as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>)) {
          setEmailReady(true);
        }
        if (defaultsPending.current && next.liveRacing !== true) {
          setPrefs({ ...next, liveRacing: true });
          void alertsApi.savePrefs({ liveRacing: true }).catch(() => undefined);
          return;
        }
        setPrefs(next);
      })
      .catch(() => setPrefs(DEFAULT_PREFS));
    api
      .get<{ preferences?: { email_enabled?: boolean; email_configured?: boolean; emailConfigured?: boolean } }>("/api/my-racing/preferences", { signal: controller.signal })
      .then((body) => {
        const configured = emailSendingConfigured(body as unknown as Record<string, unknown>, body.preferences as unknown as Record<string, unknown>);
        if (configured) setEmailReady(true);
        const stored = body.preferences?.email_enabled;
        if (!configured) {
          setEmailOn(false);
          return;
        }
        if (defaultsPending.current) {
          setEmailOn(true);
          if (stored !== true) void api.patch("/api/my-racing/preferences", { email_enabled: true }).catch(() => undefined);
          return;
        }
        setEmailOn(stored !== false);
      })
      .catch(() => setEmailOn(false));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const next: Record<string, boolean> = {};
    for (const category of ALERT_CATEGORIES) {
      const server = n.categories.find((item) => item.key === category.key);
      const fallbackOn = alertDefaultsPending() || (category.key === "tv_live" ? prefs?.liveRacing !== false : !server || server.level !== "off");
      next[category.key] = localLevels[category.key] ?? fallbackOn;
    }
    setLevels(next);
    if (!appliedDefaults.current && alertDefaultsPending() && prefs && n.settings) {
      appliedDefaults.current = true;
      const onLevels = Object.fromEntries(ALERT_CATEGORIES.map((category) => [category.key, true]));
      setLocalLevels((current) => ({ ...onLevels, ...current }));
      const off = n.categories.filter((item) => item.level === "off").map((item) => item.key);
      if (off.length) {
        const categories = Object.fromEntries(off.map((key) => [key, "all" as const]));
        void n.save({ categories }).catch(() => undefined);
      }
      rememberAlertDefaults();
    }
  }, [n, n.categories, n.settings, prefs, localLevels]);

  if (!features.ready && !prefs) return <p role="status">Loading alert choices…</p>;
  if (features.ready && !flags.alertSettings) return null;
  if (!prefs) return <p role="status">Loading alert choices…</p>;
  const emailConfigured = emailReady || emailSendingConfigured(flags as unknown as Record<string, unknown>);

  async function savePrefs(patch: Partial<AlertPrefs>) {
    setBusy(true);
    onError("");
    try {
      const body = await alertsApi.savePrefs(patch);
      setPrefs(body.prefs);
      onNotice("Saved.");
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "Those alert settings didn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCategory(key: AlertCategoryKey, on: boolean) {
    setLevels((current) => ({ ...current, [key]: on }));
    setLocalLevels((current) => ({ ...current, [key]: on }));
    if (key === "tv_live") {
      await savePrefs({ liveRacing: on });
      return;
    }
    const level: AlertLevel = on ? "all" : "off";
    if (!n.categories.some((item) => item.key === key)) {
      onNotice("Saved.");
      return;
    }
    try {
      await n.save({ categories: { [key]: level } });
      onNotice("Saved.");
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "That category didn't save.");
    }
  }

  async function toggleEmail(on: boolean) {
    if (!emailReady && !emailSendingConfigured(flags as unknown as Record<string, unknown>)) return;
    setEmailOn(on);
    try {
      await api.patch("/api/my-racing/preferences", { email_enabled: on });
      onNotice(on ? "Email alerts are on." : "Email alerts are off.");
    } catch (reason) {
      setEmailOn(!on);
      onError(reason instanceof Error ? reason.message : "Email alerts didn't save.");
    }
  }

  return (
    <>
      <section className="panel account-profile acct-section as-card" aria-labelledby="as-cats">
        <h2 id="as-cats">What to send</h2>
        {ALERT_CATEGORIES.map((category) => (
          <div key={category.key} className="as-row">
            <span>
              <strong>{category.label}</strong>
              <small>{category.hint}</small>
            </span>
            <Toggle label={category.label} on={levels[category.key] !== false} disabled={busy} onChange={(next) => void toggleCategory(category.key, next)} />
          </div>
        ))}
      </section>

      <section className="panel account-profile acct-section as-card" aria-labelledby="as-channels">
        <h2 id="as-channels">How alerts reach you</h2>
        <div className="as-row">
          <span>
            <strong>Push</strong>
            <small>
              {n.pushState === "on"
                ? "On for this device."
                : n.settings && n.settings.devices > 0
                  ? `${n.settings.devices} ${n.settings.devices === 1 ? "device gets" : "devices get"} alerts when Stayblz is closed. This device is off.`
                  : "Off. Stayblz can still use the bell or email."}
            </small>
          </span>
          <Toggle
            label="Push"
            on={n.pushState === "on"}
            disabled={busy}
            onChange={(next) => {
              void (async () => {
                setBusy(true);
                onError("");
                try {
                  if (next) {
                    const answer = await n.enable();
                    if (answer === "granted") {
                      await alertsApi.pushOptIn("settings").catch(() => undefined);
                      onNotice("Push alerts are on for this device.");
                    } else {
                      onNotice("This browser didn't allow push. Email can still bring you back.");
                    }
                  } else {
                    await n.setPush(false);
                    onNotice("Push is off for this device.");
                  }
                } catch (reason) {
                  onError(reason instanceof Error ? reason.message : "Push didn't change.");
                } finally {
                  setBusy(false);
                }
              })();
            }}
          />
        </div>
        <div className="as-row">
          <span>
            <strong>Email</strong>
            <small>{emailConfigured ? "Email alerts go to the address on this account." : EMAIL_UNCONFIGURED_NOTE}</small>
          </span>
          <Toggle label="Email" on={emailConfigured && emailOn} disabled={busy || !emailConfigured} onChange={(next) => void toggleEmail(next)} />
        </div>
      </section>

      <section className="panel account-profile acct-section as-card" aria-labelledby="as-quiet">
        <h2 id="as-quiet">Quiet hours and cap</h2>
        <div className="as-fields">
          <label>
            Timezone
            <select value={prefs.timezone} disabled={busy} onChange={(event) => void savePrefs({ timezone: event.target.value })}>
              {[prefs.timezone, ...ZONES.filter((zone) => zone !== prefs.timezone)].map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </select>
          </label>
          <label>
            Daily push cap
            <input
              type="number"
              min={0}
              max={20}
              value={prefs.dailyPushCap}
              disabled={busy}
              onChange={(event) => void savePrefs({ dailyPushCap: Number(event.target.value) })}
            />
          </label>
          <label>
            Quiet from
            <select value={prefs.quietStart} disabled={busy} onChange={(event) => void savePrefs({ quietStart: Number(event.target.value) })}>
              {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
            </select>
          </label>
          <label>
            Quiet until
            <select value={prefs.quietEnd} disabled={busy} onChange={(event) => void savePrefs({ quietEnd: Number(event.target.value) })}>
              {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
            </select>
          </label>
        </div>
      </section>
    </>
  );
}
