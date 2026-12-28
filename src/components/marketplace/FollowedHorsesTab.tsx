import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import PublicHorsesPanel from "../virtual/PublicHorsesPanel";
import { useVirtualApis, virtualHorsePath } from "../virtual/api";
import "../virtual/virtual.css";

const RacingHorsesPanel = lazy(() => import("../virtual/RacingHorsesPanel"));

/**
 * Marketplace → Followed horses. Reuses Virtual Stayblz public discovery: members' horses and
 * US/Canada race horses, most followed first, with Follow and Track on each row.
 */
export default function FollowedHorsesTab() {
  const apis = useVirtualApis();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  return (
    <section className="mp-followed" aria-label="Followed horses">
      <header className="mp-followed-head gx-glass">
        <span className="mp-kicker">
          <span className="mp-pulse" aria-hidden="true" /> Horses members follow
        </span>
        <h2>Followed horses</h2>
        <p>
          These are horses Stayblz members are following and racing soon. Follow one to get alerts when it is entered,
          scratched, or about to race.
        </p>
        <label className="mp-followed-search">
          <span className="mp-field-label">Search horses by name</span>
          <input
            type="search"
            value={q}
            maxLength={60}
            placeholder="Search horses by name"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </header>

      <div className="mp-followed-source">
        <h3 className="mp-followed-list-head">Race horses</h3>
        <Suspense fallback={<p className="mp-count" aria-busy="true">Loading race horses…</p>}>
          <RacingHorsesPanel
            client={apis.personal}
            mode="personal"
            q={q}
            filters={false}
            oneTapFollow
            onOpenTracked={(id) => navigate(virtualHorsePath("personal", id))}
          />
        </Suspense>
      </div>

      <div className="mp-followed-source">
        <h3 className="mp-followed-list-head">Members' horses</h3>
        <PublicHorsesPanel q={q} filters={false} oneTapFollow />
      </div>
    </section>
  );
}
