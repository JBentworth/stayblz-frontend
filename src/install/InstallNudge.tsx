import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import BriefNotice from "../components/ui/BriefNotice";
import InstallGuide, { AppGlyph } from "./InstallGuide";
import { installPlatform, useInstall } from "./installState";

const PHONES = new Set(["ios-safari", "ios-other", "android"]);

/**
 * Phones still using Stayblz in the browser get a short "Get the Stayblz app" card at most every 3 days (boss,
 * 2026-11-29: people struggle to install the app). On phones the header's install button lives in the menu, so this
 * is the one place it's offered on its own. It waits a few seconds so it never lands on top of another notice.
 * One tap opens the browser's own install box, or the step-by-step directions.
 * On Stayblz TV the note sits in the page, so it cannot cover Today's card.
 */
export default function InstallNudge() {
  const { installed, canPrompt, prompt } = useInstall();
  const [ready, setReady] = useState(false);
  const [guide, setGuide] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [allowSlot] = useState(() => {
    try {
      return Date.now() - (Number(localStorage.getItem("stayblz.installNudge.shownAt")) || 0) >= 3 * 86_400_000;
    } catch {
      return true;
    }
  });
  const phone = PHONES.has(installPlatform());

  useEffect(() => {
    if (!phone || installed) return;
    const timer = window.setTimeout(() => setReady(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [phone, installed]);

  useLayoutEffect(() => {
    const find = () => {
      const next = document.getElementById("install-note-slot");
      setSlot((current) => (current === next ? current : next));
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const markShown = () => {
    try {
      localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    } catch {
      /* Storage blocked: it may show again next visit, which is harmless. */
    }
  };
  useEffect(() => {
    if (phone && !installed && ready && slot && allowSlot && !dismissed) markShown();
  }, [phone, installed, ready, slot, allowSlot, dismissed]);

  if (!phone || installed) return null;
  const open = async () => {
    if (canPrompt && (await prompt().then(() => true, () => false))) return;
    setGuide(true);
  };
  return (
    <>
      {ready && slot && allowSlot && !dismissed && createPortal(
        <div className="page-note gx-glass" role="note" aria-label="Get the Stayblz app">
          <span className="brief-notice-icon" aria-hidden="true"><AppGlyph size={16} /></span>
          <p>
            <strong>Get the Stayblz app.</strong> Add it to your Home Screen: it opens full screen and can send you notifications.{" "}
            <button type="button" className="page-note-setup" onClick={open}>How to install</button>
          </p>
          <button
            type="button"
            className="page-note-close"
            aria-label="Dismiss"
            onClick={() => {
              markShown();
              setDismissed(true);
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>,
        slot,
      )}
      {ready && !slot && (
        <BriefNotice storageKey="stayblz.installNudge.shownAt" everyDays={3} seconds={12} title="Get the Stayblz app." icon={<AppGlyph size={16} />}>
          Add it to your Home Screen: it opens full screen and can send you notifications.{" "}
          <button type="button" className="brief-notice-link" onClick={open}>
            How to install
          </button>
        </BriefNotice>
      )}
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </>
  );
}
