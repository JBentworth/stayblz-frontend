import type { MonitorMode } from "./types";

export const MONITOR_MODES: { id: MonitorMode; title: string; text: string }[] = [
  { id: "watch", title: "Just watch", text: "Live view only. No automatic alarms." },
  { id: "foaling", title: "Foaling", text: "Watch a mare and alarm when foaling starts." },
  { id: "security", title: "Security", text: "Alarm when someone enters after hours." },
  { id: "vet_alert", title: "Vet high alert", text: "Alarm on a horse that needs a close watch." },
];

export default function ModePicker({
  value,
  onChange,
}: {
  value: MonitorMode;
  onChange: (mode: MonitorMode) => void;
}) {
  return (
    <div className="bw-mode-grid">
      {MONITOR_MODES.map((mode) => (
        <button
          key={mode.id}
          type="button"
          className={`bw-mode-card${value === mode.id ? " is-on" : ""}`}
          aria-pressed={value === mode.id}
          onClick={() => onChange(mode.id)}
        >
          <strong>{mode.title}</strong>
          <span>{mode.text}</span>
        </button>
      ))}
    </div>
  );
}
