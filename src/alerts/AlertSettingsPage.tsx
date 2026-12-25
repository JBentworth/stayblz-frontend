import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { useFeatureGate } from "../features/flags";
import { useNotifications } from "../notifications/NotificationsContext";
import type { AlertLevel } from "../notifications/notifyApi";
import {
  ALERT_CATEGORIES,
  DEFAULT_PREFS,
  alertDefaultsPending,
  pushPermissionDenied,
  rememberAlertDefaults,
  type AlertCategoryKey,
  type AlertPrefs,
} from "./alertContract";
import { PROMPT_BENEFIT } from "./alertPrompt";
import { alertsApi } from "./alertsApi";
import "./alert-settings.css";

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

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

/** /settings/notifications — category toggles, quiet hours, and the push, email, and SMS channels. */
export default function AlertSettingsPage() {
  const features = useFeatureGate();
  const flags = features.flags;
  const n = useNotifications();
  const [params] = useSearchParams();
  const [prefs, setPrefs] = useState<AlertPrefs | null>(null);
  const [levels, setLevels] = useState<Record<string, boolean>>({});
  const [localLevels, setLocalLevels] = useState<Record<string, boolean>>({});
  const [emailOn, setEmailOn] = useState(true);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const askedPush = useRef(false);
  const appliedDefaults = useRef(false);
  const defaultsPending = useRef(alertDefaultsPending());

  useEffect(() => {
    // Start the page's own reads on mount. Waiting for /api/features left this
    // screen idle until the signed-in shell finished its own requests.
    const controller = new AbortController();
    alertsApi
      .prefs(controller.signal)
      .then((body) => {
        const next = body.prefs ?? DEFAULT_PREFS;
        if (defaultsPending.current && next.liveRacing !== true) {
          setPrefs({ ...next, liveRacing: true });
          void alertsApi.savePrefs({ liveRacing: true }).catch(() => undefined);
          return;
        }
        setPrefs(next);
      })
      .catch(() => setPrefs(DEFAULT_PREFS));
    api
      .get<{ preferences?: { email_enabled?: boolean } }>("/api/my-racing/preferences", { signal: controller.signal })
      .then((body) => {
        const stored = body.preferences?.email_enabled;
        if (defaultsPending.current) {
          setEmailOn(true);
          if (stored !== true) void api.patch("/api/my-racing/preferences", { email_enabled: true }).catch(() => undefined);
          return;
        }
        setEmailOn(stored !== false);
      })
      .catch(() => setEmailOn(true));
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

  useEffect(() => {
    if (!features.ready || !flags.alertSettings || params.get("enable") !== "push" || askedPush.current) return;
    askedPush.current = true;
    void n.enable().then((answer) => {
      if (answer === "granted") void alertsApi.pushOptIn("enable-push").catch(() => undefined);
    }).catch(() => undefined);
  }, [features.ready, flags.alertSettings, n, params]);

  if (!flags.alertSettings) {
    if (!features.settled) return <StayblzLoading label="Loading alert settings…" />;
    return <Navigate to={`/account/notifications${params.toString() ? `?${params}` : ""}`} replace />;
  }
  if (!prefs || !n.settings) return <StayblzLoading label="Loading alert settings…" />;

  async function savePrefs(patch: Partial<AlertPrefs>) {
    setBusy(true);
    setError("");
    try {
      const body = await alertsApi.savePrefs(patch);
      setPrefs(body.prefs);
      setNotice("Saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Those alert settings didn't save.");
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
      setNotice("Saved.");
      return;
    }
    try {
      await n.save({ categories: { [key]: level } });
      setNotice("Saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That category didn't save.");
    }
  }

  async function toggleEmail(on: boolean) {
    setEmailOn(on);
    try {
      await api.patch("/api/my-racing/preferences", { email_enabled: on });
      setNotice(on ? "Email alerts are on." : "Email alerts are off.");
    } catch (reason) {
      setEmailOn(!on);
      setError(reason instanceof Error ? reason.message : "Email alerts didn't save.");
    }
  }

  async function togglePush(on: boolean) {
    setBusy(true);
    setError("");
    try {
      if (on) {
        const answer = await n.enable();
        if (answer === "granted") {
          await alertsApi.pushOptIn("settings").catch(() => undefined);
          setNotice("Push alerts are on for this device.");
        } else {
          setNotice("This browser didn't allow push. Email can still bring you back.");
        }
      } else {
        await n.setPush(false);
        setNotice("Push is off for this device.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Push didn't change.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Your account</div>
        <h1>Alert settings</h1>
        <p className="sub">Choose what Stayblz tells you about, and how it reaches you.</p>
      </header>

      <section className="as-hero" aria-labelledby="as-push-hero">
        <div className="as-hero-row">
          <div>
            <h2 id="as-push-hero">{n.pushState === "on" ? "Push alerts are on" : "Turn on push alerts"}</h2>
            <p className="as-benefit">{n.pushState === "on" ? "This device can get alerts even when Stayblz is closed." : PROMPT_BENEFIT}</p>
            {n.pushState !== "on" && (n.permission === "denied" || pushPermissionDenied()) && (
              <p className="as-help">How to turn on alerts: open this browser’s site settings and allow notifications for Stayblz.</p>
            )}
          </div>
          {n.pushState === "on" ? <span className="as-chip">On</span> : n.permission === "denied" || pushPermissionDenied() ? null : (
            <button type="button" className="as-turnon" disabled={busy} onClick={() => void togglePush(true)}>
              <BellIcon />
              Turn on alerts
            </button>
          )}
        </div>
      </section>

      <div className="as-grid">
      <div className="as-col">
      <section className="as-card" aria-labelledby="as-cats">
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
      </div>

      <div className="as-col">
      <section className="as-card" aria-labelledby="as-channels">
        <h2 id="as-channels">How alerts reach you</h2>
        <div className="as-row">
          <span>
            <strong>Push</strong>
            <small>{n.pushState === "on" ? "On for this device." : "Off. Stayblz can still use the bell, email, or a text."}</small>
          </span>
          <Toggle label="Push" on={n.pushState === "on"} disabled={busy} onChange={(next) => void togglePush(next)} />
        </div>
        <div className="as-row">
          <span>
            <strong>Email</strong>
            <small>Used when push is off, so an alert can still reach you.</small>
          </span>
          <Toggle label="Email" on={emailOn} disabled={busy} onChange={(next) => void toggleEmail(next)} />
        </div>
        <div className="as-soon">
          <strong>SMS</strong>
          <p>Phone verification is coming soon. Texts stay off until a number can be verified.</p>
          <label className="as-fields">
            Mobile number
            <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" placeholder="Coming soon" disabled />
          </label>
        </div>
      </section>

      <section className="as-card" aria-labelledby="as-quiet">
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
      </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <p className="as-hint"><Link to="/account/notifications">More notification choices</Link></p>
    </div>
  );
}
