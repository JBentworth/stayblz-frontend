import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { appUpdate, dismissAppUpdate } from "../../appUpdate";
import { reloadAppForUpdate } from "../../staleBuild";
import "./status.css";

function outdatedScreenVisible() {
  return typeof document !== "undefined" && !!document.querySelector(".status-outdated");
}

/**
 * Unobtrusive notice when a newer Stayblz build is live. Desktop keeps it in the
 * corner; phones dock a slim bar above the tab bar. Reload is the person's choice.
 */
export default function UpdateNotice() {
  const available = useSyncExternalStore(appUpdate.subscribe, appUpdate.get, appUpdate.get);
  const [recovery, setRecovery] = useState(outdatedScreenVisible);
  useEffect(() => {
    const sync = () => setRecovery(outdatedScreenVisible());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  if (!available || recovery) return null;

  return createPortal(
    <div className="update-notice gx-layer" role="status" aria-live="polite" aria-label="New version available">
      <span className="update-notice-copy">
        <strong>New version ready</strong>
        <span>Reload to update Stayblz.</span>
      </span>
      <button type="button" className="update-notice-reload" onClick={() => void reloadAppForUpdate()}>
        Reload
      </button>
      <button type="button" className="update-notice-hide" aria-label="Dismiss" onClick={dismissAppUpdate}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>,
    document.body,
  );
}
