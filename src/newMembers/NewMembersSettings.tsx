import { useEffect, useState } from "react";
import { useFeatures } from "../features/flags";
import { useNotifications } from "../notifications/NotificationsContext";
import type { AlertLevel } from "../notifications/notifyApi";
import { NEW_MEMBERS_CATEGORY, categoryLevelFor, prefsFromLevel } from "./contract";
import "./new-members.css";

/** In-app and push switches for new-member alerts. Hidden when the flag is off. */
export default function NewMembersSettings({
  disabled,
  onSaved,
  onError,
}: {
  disabled?: boolean;
  onSaved?: (text: string) => void;
  onError?: (text: string) => void;
}) {
  const flags = useFeatures();
  const n = useNotifications();
  const category = n.categories.find((item) => item.key === NEW_MEMBERS_CATEGORY);
  const fromLevel = prefsFromLevel(category?.level);
  const [inApp, setInApp] = useState(n.settings?.newMembersInApp ?? fromLevel.inApp);
  const [push, setPush] = useState(n.settings?.newMembersPush ?? fromLevel.push);

  useEffect(() => {
    setInApp(n.settings?.newMembersInApp ?? fromLevel.inApp);
    setPush(n.settings?.newMembersPush ?? fromLevel.push);
  }, [n.settings?.newMembersInApp, n.settings?.newMembersPush, fromLevel.inApp, fromLevel.push]);

  if (!flags.newMemberNotifications || !n.settings) return null;

  async function save(nextInApp: boolean, nextPush: boolean) {
    const previous = { inApp, push };
    setInApp(nextInApp);
    setPush(nextPush);
    const level: AlertLevel = categoryLevelFor(nextInApp, nextPush);
    try {
      const changes: { categories: Record<string, AlertLevel>; newMembersInApp?: boolean; newMembersPush?: boolean } = {
        categories: { [NEW_MEMBERS_CATEGORY]: level },
      };
      // Older servers reject unknown setting keys. Send the dedicated switches only when this server already has them.
      if (typeof n.settings?.newMembersInApp === "boolean" || typeof n.settings?.newMembersPush === "boolean") {
        changes.newMembersInApp = nextInApp;
        changes.newMembersPush = nextPush;
      }
      await n.save(changes);
      onSaved?.("Saved.");
    } catch (reason) {
      setInApp(previous.inApp);
      setPush(previous.push);
      onError?.(reason instanceof Error ? reason.message : "New members settings didn't save.");
    }
  }

  return (
    <section className="panel account-profile acct-section" aria-labelledby="nm-settings">
      <h2 id="nm-settings">New members</h2>
      <p className="nt-small">When someone joins Stayblz, invite you to connect or follow.</p>
      <label className="acct-toggle">
        <input
          type="checkbox"
          checked={inApp}
          disabled={disabled || !n.settings.enabled}
          onChange={(event) => void save(event.target.checked, event.target.checked ? push : false)}
        />
        <span>
          In-app
          <small>Show new members in the bell and as a card while Stayblz is open.</small>
        </span>
      </label>
      <label className="acct-toggle">
        <input
          type="checkbox"
          checked={push}
          disabled={disabled || !n.settings.enabled || !inApp}
          onChange={(event) => void save(true, event.target.checked)}
        />
        <span>
          Push
          <small>Send a notification to this device when Stayblz is closed.</small>
        </span>
      </label>
    </section>
  );
}
