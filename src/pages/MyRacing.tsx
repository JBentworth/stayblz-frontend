import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import NotesPanel from "../components/my-racing/NotesPanel";
import PreferencesPanel from "../components/my-racing/PreferencesPanel";
import VirtualStayblz from "../components/virtual/VirtualStayblz";
import TuneInPanel from "../components/my-racing/TuneInPanel";
import "../components/overview/overview.css";
import "../components/my-racing/my-racing.css";
import "../components/my-racing/my-racing-glass.css";

const I = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;
const NoteIcon = () => (<svg {...I}><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></svg>);
const BellIcon = () => (<svg {...I}><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></svg>);
const EyeIcon = () => (<svg {...I}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>);
const UserIcon = () => (<svg {...I} width={16} height={16}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>);
const Arrow = () => (<svg {...I} width={14} height={14} strokeWidth={2.2}><path d="M7 17 17 7M8 7h9v9" /></svg>);
const BoxIcon = () => (<svg {...I} width={16} height={16}><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M3 7l9 4 9-4M12 11v10" /></svg>);
const ClockIcon = () => (<svg {...I} width={16} height={16}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>);
const TeamIcon = () => (<svg {...I} width={16} height={16}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></svg>);

const TABS = [
  { key: "virtual", label: "Virtual Stayblz", hint: "Horses, families, and people", icon: <EyeIcon /> },
  { key: "notes", label: "My notes", hint: "Private, only you can see", icon: <NoteIcon /> },
] as const;
const ALERTS = { label: "Alert settings", hint: "Choose your updates", icon: <BellIcon /> };

export default function MyRacing() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("tab");
  const tab = selected === "notes" || selected === "alerts" ? selected : "virtual";
  const current = tab === "alerts" ? ALERTS : TABS.find((t) => t.key === tab)!;

  // Bookmarks and alerts that still say ?tab=following open the unified list.
  useEffect(() => {
    if (selected !== "following") return;
    setParams(
      (currentParams) => {
        const next = new URLSearchParams(currentParams);
        next.set("tab", "virtual");
        return next;
      },
      { replace: true },
    );
  }, [selected, setParams]);

  return (
    <div className="mrg">
      {/* ---------- Header ---------- */}
      <header className="mrg-hero gx-glass">
        <div className="mrg-hero-main">
          <span className="mrg-kicker">
            <span className="mrg-pulse" aria-hidden="true" /> Saved items and settings
          </span>
          <h1>
            My racing<span>.</span>
          </h1>
          <p>Horses, families, and people you track, plus private notes.</p>
        </div>
        <Link className="mrg-btn" to="/account">
          <UserIcon /> My account <Arrow />
        </Link>
      </header>

      <TuneInPanel />

      {/* ---------- Section tabs ---------- */}
      <nav className="mrg-tabs" aria-label="My racing sections">
        {TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            className="mrg-tab gx-glass"
            aria-pressed={tab === t.key}
            onClick={() => setParams({ tab: t.key })}
          >
            <span className="mrg-tab-icon">{t.icon}</span>
            <span className="mrg-tab-text">
              <strong>{t.label}</strong>
              <small>{t.hint}</small>
            </span>
          </button>
        ))}
      </nav>

      {/* ---------- Active panel ---------- */}
      <section className="mrg-panel gx-glass" aria-label={tab === "virtual" ? "Virtual Stayblz" : undefined} aria-labelledby={tab === "virtual" ? undefined : "mrg-panel-title"}>
        {tab !== "virtual" && (
          <header className="mrg-panel-head">
            <span className="mrg-panel-icon" aria-hidden="true">{current.icon}</span>
            <div>
              <h2 id="mrg-panel-title">{current.label}</h2>
              <p>{current.hint}</p>
            </div>
          </header>
        )}
        <div className="mrg-panel-body" key={tab}>
          {tab === "notes" ? <NotesPanel /> : tab === "alerts" ? <PreferencesPanel /> : <VirtualStayblz mode="personal" />}
        </div>
      </section>

      {/* ---------- Stable tools ---------- */}
      <aside className="mrg-stable gx-glass" aria-labelledby="mrg-stable-title">
        <div className="mrg-stable-main">
          <span className="mrg-kicker is-gold">For owners, trainers &amp; teams</span>
          <h2 id="mrg-stable-title">Stable tools</h2>
          <p>Manage horse records, training updates, and team messages in your stable workspace.</p>
          <ul className="mrg-features">
            <li><BoxIcon /> Horse records</li>
            <li><ClockIcon /> Training updates</li>
            <li><TeamIcon /> Team messages</li>
          </ul>
        </div>
        <Link className={tab === "virtual" ? "mrg-btn" : "mrg-btn mrg-btn-primary"} to="/workspace">
          Open stable workspace <Arrow />
        </Link>
      </aside>
    </div>
  );
}