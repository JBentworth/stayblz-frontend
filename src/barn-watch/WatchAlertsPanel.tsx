import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useFeatures } from "../features/flags";
import {
  getBarnWatchSettings,
  getCameraLearned,
  getWatchAlerts,
  listBarnCameras,
  resetCameraLearned,
  saveBarnWatchSettings,
  saveWatchAlerts,
} from "./api";
import { deviceTimeZone } from "./alertTime";
import type { BarnCamera, BarnWatchSettings, BarnWorkWindow, CameraLearned, WatchAlerts } from "./types";

const EMPTY: WatchAlerts = { inApp: true, sms: true, email: true, call: true };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function groupWindows(windows: BarnWorkWindow[]) {
  const groups: { key: string; days: number[]; start: string; end: string; label: string }[] = [];
  for (const window of windows) {
    const key = `${window.start}-${window.end}-${window.label}`;
    const existing = groups.find((row) => row.key === key);
    if (existing) {
      if (!existing.days.includes(window.weekday)) existing.days.push(window.weekday);
    } else {
      groups.push({ key, days: [window.weekday], start: window.start, end: window.end, label: window.label });
    }
  }
  return groups;
}

export default function WatchAlertsPanel({ barnId, canManage }: { barnId: string; canManage: boolean }) {
  const flags = useFeatures();
  const [alerts, setAlerts] = useState<WatchAlerts>(EMPTY);
  const [settings, setSettings] = useState<BarnWatchSettings>({ timezone: "", schedule: { windows: [] } });
  const [cameras, setCameras] = useState<BarnCamera[]>([]);
  const [learned, setLearned] = useState<Record<string, CameraLearned>>({});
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
    void getBarnWatchSettings(barnId, controller.signal)
      .then(async (next) => {
        if (controller.signal.aborted) return;
        if (!next.timezone && canManage) {
          const seeded = await saveBarnWatchSettings(barnId, { ...next, timezone: deviceTimeZone() });
          if (!controller.signal.aborted) setSettings(seeded);
          return;
        }
        setSettings(next);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof ApiError ? caught.message : "Barn schedule could not be loaded.");
      });
    if (canManage) {
      void listBarnCameras(barnId, controller.signal)
        .then(async (rows) => {
          if (controller.signal.aborted) return;
          setCameras(rows);
          const pairs = await Promise.all(rows.map(async (camera) => [camera.id, await getCameraLearned(barnId, camera.id, controller.signal)] as const));
          if (!controller.signal.aborted) setLearned(Object.fromEntries(pairs));
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [barnId, canManage]);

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

  const saveSchedule = async (next: BarnWatchSettings) => {
    setSettings(next);
    setSaving(true);
    setError("");
    try {
      setSettings(await saveBarnWatchSettings(barnId, next));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Barn schedule could not be saved.");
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

      {canManage ? (
        <div className="bw-schedule">
          <h3>Barn schedule</h3>
          <p className="bw-muted">Work times use the barn time zone. Restless alerts in these windows still send at least a push and a text, labeled as likely chores.</p>
          <label>
            Barn time zone
            <input
              value={settings.timezone}
              onChange={(event) => setSettings((current) => ({ ...current, timezone: event.target.value }))}
              onBlur={() => void saveSchedule(settings)}
              placeholder="Continent/City"
            />
          </label>
          <div className="bw-windows">
            {groupWindows(settings.schedule.windows).map((window) => (
              <div key={window.key} className="bw-window">
                <label>
                  What
                  <input
                    value={window.label}
                    onChange={(event) => {
                      const windows = settings.schedule.windows.map((row) =>
                        row.start === window.start && row.end === window.end ? { ...row, label: event.target.value } : row,
                      );
                      setSettings((current) => ({ ...current, schedule: { windows } }));
                    }}
                    onBlur={() => void saveSchedule(settings)}
                  />
                </label>
                <div className="bw-days">
                  {DAYS.map((label, day) => (
                    <label key={label} className="bw-toggle">
                      <input
                        type="checkbox"
                        checked={window.days.includes(day)}
                        onChange={() => {
                          const kept = settings.schedule.windows.filter((row) => !(row.start === window.start && row.end === window.end && row.label === window.label));
                          const days = window.days.includes(day) ? window.days.filter((item) => item !== day) : [...window.days, day];
                          void saveSchedule({
                            ...settings,
                            schedule: { windows: [...kept, ...days.map((weekday) => ({ weekday, start: window.start, end: window.end, label: window.label }))] },
                          });
                        }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <label>
                  Start
                  <input
                    type="time"
                    value={window.start}
                    onChange={(event) => {
                      const windows = settings.schedule.windows.map((row) =>
                        row.start === window.start && row.end === window.end ? { ...row, start: event.target.value } : row,
                      );
                      void saveSchedule({ ...settings, schedule: { windows } });
                    }}
                  />
                </label>
                <label>
                  End
                  <input
                    type="time"
                    value={window.end}
                    onChange={(event) => {
                      const windows = settings.schedule.windows.map((row) =>
                        row.start === window.start && row.end === window.end ? { ...row, end: event.target.value } : row,
                      );
                      void saveSchedule({ ...settings, schedule: { windows } });
                    }}
                  />
                </label>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="bw-btn-quiet"
            onClick={() =>
              void saveSchedule({
                ...settings,
                schedule: {
                  windows: [
                    ...settings.schedule.windows,
                    ...[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "06:00", end: "09:00", label: "Morning feed" })),
                  ],
                },
              })
            }
          >
            Add morning feed
          </button>
          <button
            type="button"
            className="bw-btn-quiet"
            onClick={() =>
              void saveSchedule({
                ...settings,
                schedule: {
                  windows: [
                    ...settings.schedule.windows,
                    ...[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "17:00", end: "19:00", label: "Evening feed" })),
                  ],
                },
              })
            }
          >
            Add evening feed
          </button>

          <h3>What Barn Watch learned</h3>
          {cameras.map((camera) => (
            <div key={camera.id} className="bw-learned">
              <p>
                <strong>{camera.name}.</strong> {learned[camera.id]?.summary ?? "Barn Watch has not changed restless alerts for this camera."}
              </p>
              <button
                type="button"
                className="bw-btn-quiet"
                onClick={() =>
                  void resetCameraLearned(barnId, camera.id).then((row) => setLearned((current) => ({ ...current, [camera.id]: row })))
                }
              >
                Reset
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
