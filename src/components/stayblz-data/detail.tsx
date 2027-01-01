import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ApiError } from "../../api";
import Modal from "../Modal";
import { Icon } from "../community/ui";
import { STAYBLZ_DATA_DETAIL_TIMEOUT_MS } from "./stayblzDataLoad";
import "./horse-profile.css";

/** Shared by the Stayblz Data tabs: the detail dialog shell and its load/retry state. */

export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** A detail dialog stops saying Loading after this long and offers Try again. */
export const DETAIL_TIMEOUT_MS = STAYBLZ_DATA_DETAIL_TIMEOUT_MS;

export function useDetail<T>(load: (signal: AbortSignal) => Promise<T>, timeoutMs = DETAIL_TIMEOUT_MS) {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useLayoutEffect(() => {
    let live = true;
    let timedOut = false;
    const controller = new AbortController();
    setState({ data: null, error: "" });
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
      if (live) setState((current) => (current.data ? current : { data: null, error: "This is taking too long to load." }));
    }, timeoutMs);
    loadRef
      .current(controller.signal)
      .then((data) => {
        if (live) setState({ data, error: "" });
      })
      .catch((e) => {
        if (!live) return;
        const isTimeout = timedOut || (e instanceof ApiError && e.code === "timeout");
        setState({
          data: null,
          error: isTimeout ? "This is taking too long to load." : errorText(e, "This record couldn't be loaded."),
        });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      live = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, timeoutMs]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

export function DetailShell({
  label,
  onClose,
  children,
  toolbar,
  barRef,
  sheetClass,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** SB-089: controls shown at the left of the sticky close bar (race prev/next). */
  toolbar?: ReactNode;
  /** SB-089: the sticky close bar, so the race dialog can find its own (portalled) modal to scroll it. */
  barRef?: RefObject<HTMLDivElement>;
  /** Extra class on the dialog box, e.g. the race sheet phone layout. */
  sheetClass?: string;
}) {
  return (
    <Modal label={label} onClose={onClose} className={`sd-modal gx-layer hp-modal${sheetClass ? ` ${sheetClass}` : ""}`}>
      <div ref={barRef} className={toolbar ? "modal-close-bar has-toolbar" : "modal-close-bar"}>
        {toolbar}
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
          <Icon.Close />
        </button>
      </div>
      <div className="sd-modal-body">{children}</div>
    </Modal>
  );
}

export function DetailState({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div className="cm-error" role="alert">
      {error}{" "}
      <button type="button" className="cm-link" onClick={retry}>
        Try again
      </button>
    </div>
  ) : (
    <p className="sd-muted" role="status">
      Loading…
    </p>
  );
}
