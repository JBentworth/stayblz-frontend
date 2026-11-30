import { useEffect, useState } from "react";
import BriefNotice from "../components/ui/BriefNotice";
import InstallGuide, { AppGlyph } from "./InstallGuide";
import { installPlatform, useInstall } from "./installState";

const PHONES = new Set(["ios-safari", "ios-other", "android"]);

/**
 * Phones still using Stayblz in the browser get a short "Get the Stayblz app" card at most every 3 days (boss,
 * 2026-11-29: people struggle to install the app). On phones the header's install button lives in the menu, so this
 * is the one place it's offered on its own. It waits a few seconds so it never lands on top of the daily
 * "Development preview" card. One tap opens the browser's own install box, or the step-by-step directions.
 */
export default function InstallNudge() {
  const { installed, canPrompt, prompt } = useInstall();
  const [ready, setReady] = useState(false);
  const [guide, setGuide] = useState(false);
  const phone = PHONES.has(installPlatform());

  useEffect(() => {
    if (!phone || installed) return;
    const timer = window.setTimeout(() => setReady(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [phone, installed]);

  if (!phone || installed) return null;
  const open = async () => {
    if (canPrompt && (await prompt().then(() => true, () => false))) return;
    setGuide(true);
  };
  return (
    <>
      {ready && (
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
