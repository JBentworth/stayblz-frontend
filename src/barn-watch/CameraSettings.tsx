import { useEffect, useState } from "react";
import { API_BASE, ApiError } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { getCameraMonitoring, listWatchInvites, saveCameraMonitoring } from "./api";
import WatchSheet from "./WatchSheet";
import { inviteContactLabel } from "./parse";
import { snapshotPath } from "./playback";
import ModePicker from "./ModePicker";
import ZoneEditor from "./ZoneEditor";
import type { BarnCamera, CameraMonitoring, MonitorSensitivity, WatchViewer } from "./types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SENS: MonitorSensitivity[] = ["low", "med", "high"];

function groupWindows(windows: { weekday: number; start: string; end: string }[]) {
  const groups: { key: string; days: number[]; start: string; end: string }[] = [];
  for (const window of windows) {
    const key = `${window.start}-${window.end}`;
    const existing = groups.find((row) => row.key === key);
    if (existing) {
      if (!existing.days.includes(window.weekday)) existing.days.push(window.weekday);
    } else {
      groups.push({ key, days: [window.weekday], start: window.start, end: window.end });
    }
  }
  return groups;
}

export default function CameraSettings({
  barnId,
  camera,
  onClose,
  onSaved,
}: {
  barnId: string;
  camera: BarnCamera;
  onClose: () => void;
  onSaved: (next: CameraMonitoring) => void;
}) {
  const [form, setForm] = useState<CameraMonitoring | null>(null);
  const [viewers, setViewers] = useState<WatchViewer[]>([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  const loaded = form !== null;

  useEffect(() => {
    const controller = new AbortController();
    setForm(null);
    setLoadError("");
    setError("");
    void Promise.all([getCameraMonitoring(barnId, camera.id, controller.signal), listWatchInvites(barnId, controller.signal).catch(() => ({ owner: null, managers: [], viewers: [], invites: [] }))])
      .then(([monitoring, list]) => {
        if (controller.signal.aborted) return;
        setForm(monitoring);
        setViewers(list.viewers);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setLoadError(caught instanceof ApiError ? caught.message : "Camera settings could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, camera.id, loadNonce]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveCameraMonitoring(barnId, camera.id, form);
      onSaved(saved);
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Camera settings could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const sensitivityIndex = form ? Math.max(0, SENS.indexOf(form.sensitivity)) : 0;

  return (
    <WatchSheet
      kicker="Camera settings"
      title={camera.name}
      onClose={onClose}
      testId="barn-watch-settings"
      stacked
      footer={
        <button type="button" className="bw-btn" disabled={saving || !loaded} onClick={() => void save()}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      }
    >
      <div className="bw-settings">
        {loadError ? (
          <>
            <p className="bw-error-text" role="alert">
              {loadError}
            </p>
            <button type="button" className="bw-btn-quiet" onClick={() => setLoadNonce((n) => n + 1)}>
              Try again
            </button>
          </>
        ) : null}

        {!loaded && !loadError ? <StayblzLoading label="Loading settings…" /> : null}

        {error ? (
          <p className="bw-error-text" role="alert">
            {error}
          </p>
        ) : null}

        {form ? (
          <>
            <h3>Monitoring mode</h3>
            <ModePicker value={form.mode} onChange={(mode) => setForm((current) => (current ? { ...current, mode } : current))} />

            <label className="bw-sens">
              Sensitivity
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={sensitivityIndex}
                onChange={(event) => setForm((current) => (current ? { ...current, sensitivity: SENS[Number(event.target.value)] ?? current.sensitivity } : current))}
              />
              <span>{form.sensitivity === "low" ? "Low" : form.sensitivity === "high" ? "High" : "Medium"}</span>
            </label>

            <h3>Schedule</h3>
            <label className="bw-toggle">
              <input
                type="checkbox"
                checked={form.schedule === "always"}
                onChange={(event) =>
                  setForm((current) => {
                    if (!current) return current;
                    return {
                      ...current,
                      schedule: event.target.checked
                        ? "always"
                        : { windows: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "22:00", end: "05:00" })) },
                    };
                  })
                }
              />
              Always
            </label>
            {form.schedule !== "always" && (
              <div className="bw-windows">
                {groupWindows(form.schedule.windows).map((window) => (
                  <div key={window.key} className="bw-window">
                    <div className="bw-days">
                      {DAYS.map((label, day) => (
                        <label key={label} className="bw-toggle">
                          <input
                            type="checkbox"
                            checked={window.days.includes(day)}
                            onChange={() =>
                              setForm((current) => {
                                if (!current || current.schedule === "always") return current;
                                const kept = current.schedule.windows.filter((row) => !(row.start === window.start && row.end === window.end));
                                const days = window.days.includes(day) ? window.days.filter((item) => item !== day) : [...window.days, day];
                                return {
                                  ...current,
                                  schedule: {
                                    windows: [...kept, ...days.map((weekday) => ({ weekday, start: window.start, end: window.end }))],
                                  },
                                };
                              })
                            }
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
                        onChange={(event) =>
                          setForm((current) => {
                            if (!current || current.schedule === "always") return current;
                            return {
                              ...current,
                              schedule: {
                                windows: current.schedule.windows.map((row) =>
                                  row.start === window.start && row.end === window.end ? { ...row, start: event.target.value } : row,
                                ),
                              },
                            };
                          })
                        }
                      />
                    </label>
                    <label>
                      End
                      <input
                        type="time"
                        value={window.end}
                        onChange={(event) =>
                          setForm((current) => {
                            if (!current || current.schedule === "always") return current;
                            return {
                              ...current,
                              schedule: {
                                windows: current.schedule.windows.map((row) =>
                                  row.start === window.start && row.end === window.end ? { ...row, end: event.target.value } : row,
                                ),
                              },
                            };
                          })
                        }
                      />
                    </label>
                  </div>
                ))}
                <button
                  type="button"
                  className="bw-btn-quiet"
                  onClick={() =>
                    setForm((current) => {
                      if (!current) return current;
                      return {
                        ...current,
                        schedule: {
                          windows: [
                            ...(current.schedule === "always" ? [] : current.schedule.windows),
                            ...[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "22:00", end: "05:00" })),
                          ],
                        },
                      };
                    })
                  }
                >
                  Add time window
                </button>
              </div>
            )}

            <h3>Who gets alerts</h3>
            <label className="bw-toggle">
              <input
                type="checkbox"
                checked={form.recipients === null}
                onChange={(event) => setForm((current) => (current ? { ...current, recipients: event.target.checked ? null : viewers.map((row) => row.id) } : current))}
              />
              Everyone who can watch
            </label>
            {form.recipients && (
              <div className="bw-recipients">
                {viewers.map((viewer) => (
                  <label key={viewer.id} className="bw-toggle">
                    <input
                      type="checkbox"
                      checked={form.recipients?.includes(viewer.id) ?? false}
                      onChange={() =>
                        setForm((current) => {
                          if (!current) return current;
                          const selected = new Set(current.recipients ?? []);
                          if (selected.has(viewer.id)) selected.delete(viewer.id);
                          else selected.add(viewer.id);
                          return { ...current, recipients: [...selected] };
                        })
                      }
                    />
                    {inviteContactLabel(viewer)}
                  </label>
                ))}
              </div>
            )}

            <h3>Zones</h3>
            <ZoneEditor
              snapshotUrl={camera.hasSnapshot ? `${API_BASE}${snapshotPath(barnId, camera.id, camera.snapshotPath)}` : ""}
              zones={form.zones}
              onChange={(zones) => setForm((current) => (current ? { ...current, zones } : current))}
            />
          </>
        ) : null}
      </div>
    </WatchSheet>
  );
}
