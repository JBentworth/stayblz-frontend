import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "../components/ui/DialogHead";
import { eventHeading } from "./alertCopy";
import { eventSnapshotPath, eventSnapshotView, watchSnapshotBlob } from "./eventSnapshot";
import { formatBarnTime } from "./parse";
import type { WatchEvent } from "./types";

export default function AlertSnapshot({
  barnId,
  event,
  stallName,
  compact = false,
}: {
  barnId: string;
  event: WatchEvent;
  stallName: string;
  compact?: boolean;
}) {
  const view = eventSnapshotView(event);
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const heading = eventHeading(event);
  const when = formatBarnTime(event.at || event.createdAt, "America/Denver");
  const stall = stallName || event.cameraName || "Stall";

  useEffect(() => {
    if (view !== "image") return;
    const node = root.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setVisible(true);
      },
      { rootMargin: "80px", threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, event.id]);

  useEffect(() => {
    if (view !== "image" || !visible) return;
    let gone = false;
    let objectUrl = "";
    setFailed(false);
    void watchSnapshotBlob(barnId, event.id, eventSnapshotPath(barnId, event))
      .then((blob) => {
        if (gone) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [barnId, event.id, event.snapshotPath, event.snapshotUrl, view, visible]);

  useEffect(() => {
    if (!open) return;
    const onKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (view === "offline") {
    return (
      <div className={`bw-preview${compact ? " is-compact" : ""}`} data-testid="barn-watch-snapshot-offline">
        Camera offline
      </div>
    );
  }

  if (view === "none" || failed) {
    return (
      <div className={`bw-preview${compact ? " is-compact" : ""}`} data-testid="barn-watch-snapshot-none">
        No snapshot
      </div>
    );
  }

  return (
    <div ref={root} className={`bw-alert-shot${compact ? " is-compact" : ""}`} data-testid="barn-watch-snapshot">
      {src ? (
        <button
          type="button"
          className="bw-alert-shot-btn"
          aria-label={`Enlarge snapshot for ${stall}`}
          onClick={() => setOpen(true)}
        >
          <img src={src} alt={`Snapshot for ${heading}`} />
        </button>
      ) : (
        <div className="bw-preview" data-testid="barn-watch-snapshot-loading">
          Loading snapshot…
        </div>
      )}
      {open && src
        ? createPortal(
            <div
              className="bw-snap-viewer gx-layer"
              role="dialog"
              aria-modal="true"
              aria-label={`Snapshot for ${stall}`}
              data-testid="barn-watch-snapshot-viewer"
              onClick={() => setOpen(false)}
            >
              <div className="bw-snap-viewer-bar">
                <div className="bw-snap-viewer-copy">
                  <strong>{stall}</strong>
                  {when ? <span>{when}</span> : null}
                </div>
                <button
                  type="button"
                  className="bw-sheet-close"
                  aria-label="Close"
                  onClick={(click) => {
                    click.stopPropagation();
                    setOpen(false);
                  }}
                >
                  <CloseIcon />
                </button>
              </div>
              <img
                className="bw-snap-viewer-img"
                src={src}
                alt={`Snapshot for ${heading}`}
                onClick={(click) => click.stopPropagation()}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
