import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { useTheme } from "../../theme";
import { useUpdates } from "../../components/updates/UpdatesContext";
import type { User } from "../../types";
import AccountHeader from "./AccountNav";
import MembershipCard from "../../registry/MembershipCard";
import { useFeatures } from "../../features/flags";
import { AlertHost, useTvAlertToggle } from "../../tv/tvAlerts";
import { canUse } from "../../components/account/roles";
import BottomBarCustomizer from "../../components/BottomBarCustomizer";
import { allowedTabs, clearTabIds, readTabIds, writeTabIds, type TabId } from "../../components/tabBar";

export default function AccountPreferences() {
  const { user, acceptUser } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const { popupOn, setPopup } = useUpdates();
  const [marketing, setMarketing] = useState(!!user?.preferences?.marketingOptIn);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const features = useFeatures();
  const alerts = useTvAlertToggle();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const tabChoices = useMemo(
    () =>
      allowedTabs({
        admin: canUse(user, "admin"),
        team: !!user?.teamTasks,
        nominations: features.nominationsCalendar,
      }),
    [user, features.nominationsCalendar],
  );
  const [tabIds, setTabIds] = useState<TabId[]>(() => readTabIds(user?.id, tabChoices));

  async function saveMarketing(next: boolean) {
    setMarketing(next);
    setError("");
    setNotice("");
    try {
      const result = await api.patch<{ user?: User }>("/api/auth/preferences", { marketingOptIn: next });
      if (result?.user?.id) acceptUser(result.user);
      setNotice("Saved.");
    } catch (reason) {
      setMarketing(!next);
      setError(reason instanceof Error ? reason.message : "This setting could not be saved.");
    }
  }

  return (
    <>
      <AlertHost />
      <AccountHeader title="Preferences" intro="How Stayblz looks and what it tells you about." />
      <div className="acct-sections">
      <section className="panel account-profile acct-section" aria-labelledby="look-title">
        <h2 id="look-title">Appearance</h2>
        <label className="acct-toggle">
          <input type="checkbox" checked={theme === "dark"} onChange={toggleTheme} />
          <span>
            Dark mode
            <small>Saved on this device. You can also switch by tapping the Stayblz logo.</small>
          </span>
        </label>
        <button type="button" className="btn acct-customize" onClick={() => setCustomizeOpen(true)}>
          Customize bottom bar
        </button>
      </section>
      <section className="panel account-profile acct-section" aria-labelledby="updates-title">
        <h2 id="updates-title">Updates</h2>
        <label className="acct-toggle">
          <input type="checkbox" checked={popupOn} onChange={(e) => void setPopup(e.target.checked)} />
          <span>
            Show a pop-up when there's a new post in Updates
            <small>
              Every post stays on the <Link to="/updates">Updates</Link> page.
            </small>
          </span>
        </label>
        <label className="acct-toggle">
          <input type="checkbox" checked={marketing} onChange={(e) => void saveMarketing(e.target.checked)} />
          <span>
            Email me Stayblz news and updates
            <small>
              We don't send newsletters yet; this records your choice for when we do. Account emails (confirmation,
              password reset) are always sent.
            </small>
          </span>
        </label>
        {features.tvAlerts && (
          <label className="acct-toggle">
            <input type="checkbox" checked={alerts.enabled} onChange={(event) => void alerts.setEnabled(event.target.checked)} />
            <span>
              TV alerts
              <small>Bells on Stayblz TV and horse pages. Turn this off to pause every TV alert.</small>
            </span>
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </section>
      {features.registryMemberships && <MembershipCard />}
      </div>
      <BottomBarCustomizer
        open={customizeOpen}
        choices={tabChoices}
        value={tabIds}
        dark={theme === "dark"}
        onClose={() => setCustomizeOpen(false)}
        onSave={(ids) => {
          writeTabIds(user?.id, ids);
          setTabIds(ids);
          setCustomizeOpen(false);
        }}
        onReset={() => {
          clearTabIds(user?.id);
          setTabIds(readTabIds(user?.id, tabChoices));
          setCustomizeOpen(false);
        }}
      />
    </>
  );
}
