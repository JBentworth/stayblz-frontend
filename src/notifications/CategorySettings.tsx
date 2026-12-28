import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import type { AlertLevel, NotificationCategory } from "./notifyApi";

/**
 * "What you hear about": one row per category the server lists (backend notification_categories), each with three
 * choices. Built from the server's list, so a new feature's alerts show up here without an app change. Chat and calls
 * have their own switches elsewhere on the page.
 */
const LEVELS: { value: AlertLevel; label: string; hint: string }[] = [
  { value: "all", label: "Notify me", hint: "on this device and in the bell" },
  { value: "bell", label: "Bell only", hint: "listed in the bell, no pop-up" },
  { value: "off", label: "Off", hint: "nothing at all" },
];
const RANK: Record<AlertLevel, number> = { off: 0, bell: 1, all: 2 };

/** Extra pointers for some categories. */
const MORE: Record<string, { to: string; text: string }> = {
  racing: { to: "/my-racing", text: "Choose horses, people and which racing alerts in My racing" },
  pre_race_followed: { to: "/marketplace?tab=followed", text: "Follow horses members are watching" },
  pre_race_community: { to: "/marketplace?tab=followed", text: "Follow horses members are watching" },
  security: { to: "/account/security", text: "Open Account security" },
};

export default function CategorySettings({
  categories,
  disabled,
  onChange,
}: {
  categories: NotificationCategory[];
  disabled: boolean;
  onChange: (key: string, level: AlertLevel) => void;
}) {
  const flags = useFeatures();
  const rows = categories.filter((c) => !c.ownSwitches);
  if (!rows.length) return null;
  return (
    <section className="panel account-profile acct-section" aria-labelledby="nt-cats">
      <h2 id="nt-cats">Everything else</h2>
      <p className="nt-small">
        Only things that are yours or that you're part of: your stables and horses, your posts, your requests and listings,
        your bills, your account. Pick how each one reaches you.
      </p>
      <ul className="nt-cats">
        {rows.map((c) => {
          const locked = c.min === "all";
          const more = MORE[c.key];
          return (
            <li key={c.key} className="nt-cat">
              <div className="nt-cat-text">
                <strong id={`nt-cat-${c.key}`}>{c.label}</strong>
                <small>{c.description}</small>
                {more && (
                  <Link to={more.to} className="nt-cat-link">
                    {more.text}
                  </Link>
                )}
                {flags.sms && (c.key === "racing" || c.key === "tune_in") && (
                  <small>These can also arrive by text when Text message is on.</small>
                )}
              </div>
              {locked ? (
                <span className="nt-cat-locked">Always on</span>
              ) : (
                <div className="nt-levels" role="radiogroup" aria-labelledby={`nt-cat-${c.key}`}>
                  {LEVELS.map((l) => {
                    const below = RANK[l.value] < RANK[c.min];
                    return (
                      <label key={l.value} className={`nt-level${c.level === l.value ? " is-on" : ""}`} title={below ? "This one can't be turned lower" : l.hint}>
                        <input
                          type="radio"
                          name={`nt-level-${c.key}`}
                          value={l.value}
                          checked={c.level === l.value}
                          disabled={disabled || below}
                          onChange={() => onChange(c.key, l.value)}
                        />
                        <span>{l.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
