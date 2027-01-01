import { useRef, useState, type PointerEvent } from "react";
import type { MonitorZone } from "./types";

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

export default function ZoneEditor({
  snapshotUrl,
  zones,
  onChange,
}: {
  snapshotUrl: string;
  zones: MonitorZone[];
  onChange: (zones: MonitorZone[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number }[]>([]);
  const [include, setInclude] = useState(true);

  const pointFromEvent = (event: PointerEvent<HTMLDivElement>): { x: number; y: number } | null => {
    const node = box.current;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return { x: clamp01((event.clientX - rect.left) / rect.width), y: clamp01((event.clientY - rect.top) / rect.height) };
  };

  const addPoint = (event: PointerEvent<HTMLDivElement>) => {
    const point = pointFromEvent(event);
    if (!point) return;
    setDraft((current) => [...current, point]);
  };

  const closeZone = () => {
    if (draft.length < 3) return;
    onChange([...zones, { include, points: draft }]);
    setDraft([]);
  };

  return (
    <div className="bw-zones">
      <div className="bw-zone-tools">
        <button type="button" className={`bw-btn-quiet${include ? " is-on" : ""}`} onClick={() => setInclude(true)}>
          Watch this area
        </button>
        <button type="button" className={`bw-btn-quiet${!include ? " is-on" : ""}`} onClick={() => setInclude(false)}>
          Ignore this area
        </button>
        <button type="button" className="bw-btn-quiet" onClick={() => setDraft([])}>
          Clear points
        </button>
      </div>
      <p className="bw-muted">Tap the picture to draw a zone. Add at least 3 points, then Save zone.</p>
      <div
        ref={box}
        className="bw-zone-stage"
        data-testid="barn-watch-zone-editor"
        onPointerDown={addPoint}
      >
        {snapshotUrl ? <img src={snapshotUrl} alt="" draggable={false} /> : <div className="bw-preview">No snapshot yet</div>}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          {zones.map((zone, index) => (
            <polygon
              key={`${zone.include ? "include" : "exclude"}-${index}`}
              points={zone.points.map((point) => `${point.x},${point.y}`).join(" ")}
              className={zone.include ? "is-include" : "is-exclude"}
            />
          ))}
          {draft.length > 0 && (
            <polyline points={draft.map((point) => `${point.x},${point.y}`).join(" ")} className="is-draft" />
          )}
        </svg>
      </div>
      {zones.length > 0 && (
        <ul className="bw-zone-list">
          {zones.map((zone, index) => (
            <li key={`${zone.include ? "include" : "exclude"}-${index}`}>
              <span>{zone.include ? "Watch" : "Ignore"} · {zone.points.length} points</span>
              <button type="button" className="bw-btn-quiet" onClick={() => onChange(zones.filter((_, i) => i !== index))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="bw-btn" disabled={draft.length < 3} onClick={closeZone}>
        Save zone
      </button>
    </div>
  );
}
