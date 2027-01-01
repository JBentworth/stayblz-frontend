import { useEffect, useRef } from "react";
import CameraPlayer from "./CameraPlayer";
import type { BarnCamera } from "./types";

export default function FullscreenWatch({
  barnId,
  cameras,
  cameraId,
  onClose,
  onChange,
  canManage,
  onSettings,
}: {
  barnId: string;
  cameras: BarnCamera[];
  cameraId: string;
  onClose: () => void;
  onChange: (cameraId: string) => void;
  canManage: boolean;
  onSettings: () => void;
}) {
  const index = Math.max(0, cameras.findIndex((camera) => camera.id === cameraId));
  const camera = cameras[index] ?? cameras[0];
  const startX = useRef(0);

  const step = (delta: number) => {
    if (!cameras.length) return;
    const next = (index + delta + cameras.length) % cameras.length;
    const row = cameras[next];
    if (row) onChange(row.id);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cameraId, cameras, onChange, onClose]);

  if (!camera) return null;

  return (
    <div className="bw-full gx-layer" data-testid="barn-watch-fullscreen">
      <div className="bw-full-bar">
        <button type="button" className="bw-btn-quiet" onClick={onClose}>
          All cameras
        </button>
        <strong>{camera.name}</strong>
        <div className="bw-actions">
          <button type="button" className="bw-btn-quiet" onClick={() => step(-1)} aria-label="Previous camera">
            Prev
          </button>
          <button type="button" className="bw-btn-quiet" onClick={() => step(1)} aria-label="Next camera">
            Next
          </button>
          {canManage ? (
            <button type="button" className="bw-gear" aria-label={`Settings for ${camera.name}`} onClick={onSettings}>
              Gear
            </button>
          ) : null}
        </div>
      </div>
      <div
        className="bw-full-stage"
        onTouchStart={(event) => {
          startX.current = event.changedTouches[0]?.clientX ?? 0;
        }}
        onTouchEnd={(event) => {
          const dx = (event.changedTouches[0]?.clientX ?? 0) - startX.current;
          if (dx > 50) step(-1);
          if (dx < -50) step(1);
        }}
      >
        <CameraPlayer key={`${barnId}:${camera.id}:main`} barnId={barnId} camera={camera} quality="main" />
      </div>
    </div>
  );
}
