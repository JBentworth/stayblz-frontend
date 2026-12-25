import { useState } from "react";
import type { AlertLevel, NotificationCategory } from "./notifyApi";
import { useNotifications } from "./NotificationsContext";

/** Categories the growth pushes use. Shown even before the server lists them. */
export const GROWTH_CATEGORIES: NotificationCategory[] = [
  {
    key: "horse_discovery",
    label: "Horse follow prompts",
    description: "A nudge when a horse you might follow shows up, including “Want to follow?”.",
    level: "bell",
    default: "bell",
    min: "off",
    ownSwitches: false,
  },
  {
    key: "weekly_racing_digest",
    label: "Your racing week",
    description: "A weekly note on the horses and people you follow.",
    level: "bell",
    default: "bell",
    min: "off",
    ownSwitches: false,
  },
  {
    key: "pre_race_followed",
    label: "Followed horse pre-race",
    description: "A heads-up when a horse you follow is about to race.",
    level: "all",
    default: "all",
    min: "off",
    ownSwitches: false,
  },
  {
    key: "pre_race_community",
    label: "Community horse pre-race",
    description: "A heads-up when a horse other Stayblz members follow is about to race.",
    level: "all",
    default: "all",
    min: "off",
    ownSwitches: false,
  },
];

const LEVELS: { value: AlertLevel; label: string }[] = [
  { value: "all", label: "Notify me" },
  { value: "bell", label: "Bell only" },
  { value: "off", label: "Off" },
];

export function withGrowthCategories(categories: NotificationCategory[]): NotificationCategory[] {
  const present = new Set(categories.map((category) => category.key));
  return [...categories, ...GROWTH_CATEGORIES.filter((category) => !present.has(category.key))];
}

/** The two growth categories, with the same Notify me / Bell only / Off control. */
export default function GrowthAlertRows() {
  const n = useNotifications();
  const [picked, setPicked] = useState<Record<string, AlertLevel>>({});
  const [error, setError] = useState("");
  const rows = GROWTH_CATEGORIES.map((category) => {
    const server = n.categories.find((item) => item.key === category.key);
    return { ...category, ...(server ?? {}), level: server?.level ?? picked[category.key] ?? category.level };
  });

  return (
    <ul className="nt-cats">
      {rows.map((category) => (
        <li key={category.key} className="nt-cat">
          <div className="nt-cat-text">
            <strong id={`gd-alert-${category.key}`}>{category.label}</strong>
            <small>{category.description}</small>
          </div>
          <div className="nt-levels" role="radiogroup" aria-labelledby={`gd-alert-${category.key}`}>
            {LEVELS.map((level) => (
              <label key={level.value} className={`nt-level${category.level === level.value ? " is-on" : ""}`}>
                <input
                  type="radio"
                  name={`gd-alert-${category.key}`}
                  value={level.value}
                  checked={category.level === level.value}
                  onChange={() => {
                    const previous = category.level;
                    setPicked((current) => ({ ...current, [category.key]: level.value }));
                    setError("");
                    void n.save({ categories: { [category.key]: level.value } }).catch(() => {
                      setPicked((current) => ({ ...current, [category.key]: previous }));
                      setError("That alert choice didn't save. Try again.");
                    });
                  }}
                />
                <span>{level.label}</span>
              </label>
            ))}
          </div>
        </li>
      ))}
      {error && <p className="form-error">{error}</p>}
    </ul>
  );
}
