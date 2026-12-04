import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useWorkspace, StableGate } from "../workspace";
import StableActivity from "../components/overview/StableActivity";
import MyStableInvitations from "../components/overview/MyStableInvitations";
import "../components/overview/overview.css";
import "../components/stable-glass.css";
export default function StableWorkspace() {
  const { active } = useWorkspace();
  useStableFromLink();
  return (
    <div className="overview sg-page sg-overview">
      <header className="ov-heading">
        <div>
          <span className="ov-kicker">OPTIONAL · STABLE OPERATIONS</span>
          <h1>
            {active?.name ?? "Stable workspace"}
            <span>.</span>
          </h1>
          <p>
            A private place for your horses, training records, and team’s daily
            work.
          </p>
        </div>
        <Link className="ws-button" to="/dashboard">
          Racing overview ↗
        </Link>
      </header>
      <nav className="ov-jumps" aria-label="Stable workspace sections">
        {[
          ["/stables", "Stables & team"],
          ["/inventory", "Horse inventory"],
          ["/tracker", "Training & condition"],
          ["/workspace/virtual", "Virtual Stayblz"],
          ["/team-messages", "Team messages"],
        ].map(([to, label]) => (
          <Link key={to} to={to}>
            {label} ↗
          </Link>
        ))}
      </nav>
      <MyStableInvitations />
      <StableGate>
        <StableActivity />
      </StableGate>
    </div>
  );
}

/**
 * `/workspace?stable=<id>` (links in notifications: someone joined your team, you're the owner now…) opens that stable.
 * A stable you joined a moment ago isn't in the list yet, so the list reloads once before giving up.
 */
function useStableFromLink() {
  const { stables, loading, select, reload } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const wanted = params.get("stable");
  const reloaded = useRef(false);
  useEffect(() => {
    if (!wanted || loading) return;
    if (stables.some((s) => s.id === wanted)) select(wanted);
    else if (!reloaded.current) {
      reloaded.current = true;
      void reload();
      return;
    }
    const next = new URLSearchParams(params);
    next.delete("stable");
    setParams(next, { replace: true });
  }, [wanted, loading, stables, select, reload, params, setParams]);
}
