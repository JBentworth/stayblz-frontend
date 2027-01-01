import { useEffect, useState } from "react";
import { API_BASE, ApiError } from "../api";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { getCameraMonitoring, listWatchInvites, saveCameraMonitoring } from "./api";
import { DEFAULT_MONITORING, inviteContactLabel } from "./parse";
import { snapshotPath } from "./playback";
import ModePicker from "./ModePicker";
import ZoneEditor from "./ZoneEditor";
import type { BarnCamera, CameraMonitoring, MonitorSensitivity, WatchViewer } from "./types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SENS: MonitorSensitivity[] = ["low", "med", "high"];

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
  const [form, setForm] = useState<CameraMonitoring>(DEFAULT_MONITORING);
  const [viewers, setViewers] = useState<WatchViewer[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([getCameraMonitoring(barnId, camera.id, controller.signal), listWatchInvites(barnId, controller.signal).catch(() => ({ viewers: [], invites: [] }))])
      .then(([monitoring, list]) => {
        if (controller.signal.aborted) return;
        setForm(monitoring);
        setViewers(list.viewers);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "Camera settings could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, camera.id]);

  const save = async () => {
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

  const sensitivityIndex = Math.max(0, SENS.indexOf(form.sensitivity));

  return (
    <Modal onClose={onClose} label={`${camera.name} monitoring`} className="modal-wide gx-layer">
      <DialogHead kicker="Camera settings" title={camera.name} onClose={onClose} />
      <div className="bw-settings" data-testid="barn-watch-settings">
        {error ? (
          <p className="bw-error-text" role="alert">
            {error}
          </p>
        ) : null}

        <h3>Monitoring mode</h3>
        <ModePicker value={form.mode} onChange={(mode) => setForm((current) => ({ ...current, mode }))} />

        <label className="bw-sens">
          Sensitivity
          <input
            type="range"
            min={0}
            max={2}
            step={1}
            value={sensitivityIndex}
            onChange={(event) => setForm((current) => ({ ...current, sensitivity: SENS[Number(event.target.value)] ?? "med" }))}
          />
          <span>{form.sensitivity === "low" ? "Low" : form.sensitivity === "high" ? "High" : "Medium"}</span>
        </label>

        <h3>Schedule</h3>
        <label className="bw-toggle">
          <input
            type="checkbox"
            checked={form.schedule.always}
            onChange={(event) => setForm((current) => ({ ...current, schedule: { ...current.schedule, always: event.target.checked } }))}
          />
          Always
        </label>
        {!form.schedule.always && (
          <div className="bw-windows">
            {form.schedule.windows.map((window, index) => (
              <div key={index} className="bw-window">
                <div className="bw-days">
                  {DAYS.map((label, day) => (
                    <label key={label} className="bw-toggle">
                      <input
                        type="checkbox"
                        checked={window.days.includes(day)}
                        onChange={() =>
                          setForm((current) => {
                            const windows = current.schedule.windows.map((row, i) => {
                              if (i !== index) return row;
                              const days = row.days.includes(day) ? row.days.filter((item) => item !== day) : [...row.days, day];
                              return { ...row, days };
                            });
                            return { ...current, schedule: { ...current.schedule, windows } };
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
                      setForm((current) => ({
                        ...current,
                        schedule: {
                          ...current.schedule,
                          windows: current.schedule.windows.map((row, i) => (i === index ? { ...row, start: event.target.value } : row)),
                        },
                      }))
                    }
                  />
                </label>
                <label>
                  End
                  <input
                    type="time"
                    value={window.end}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        schedule: {
                          ...current.schedule,
                          windows: current.schedule.windows.map((row, i) => (i === index ? { ...row, end: event.target.value } : row)),
                        },
                      }))
                    }
                  />
                </label>
              </div>
            ))}
            <button
              type="button"
              className="bw-btn-quiet"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  schedule: { always: false, windows: [...current.schedule.windows, { days: [0, 1, 2, 3, 4, 5, 6], start: "22:00", end: "05:00" }] },
                }))
              }
            >
              Add time window
            </button>
          </div>
        )}

        <h3>Zones</h3>
        <ZoneEditor
          snapshotUrl={`${API_BASE}${snapshotPath(barnId, camera.id)}`}
          zones={form.zones}
          onChange={(zones) => setForm((current) => ({ ...current, zones }))}
        />

        <h3>Who gets alerts</h3>
        <label className="bw-toggle">
          <input
            type="checkbox"
            checked={form.recipients === null}
            onChange={(event) => setForm((current) => ({ ...current, recipients: event.target.checked ? null : viewers.map((row) => row.id) }))}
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

        <button type="button" className="bw-btn" disabled={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      </div>
    </Modal>
  );
}
