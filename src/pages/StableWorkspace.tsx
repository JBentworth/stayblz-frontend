import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useWorkspace, StableGate } from "../workspace";
import { useBarnInventory } from "../barnInventory";
import StableActivity from "../components/overview/StableActivity";
import MyStableInvitations from "../components/overview/MyStableInvitations";
import WorkspaceHome from "../components/workspace/WorkspaceHome";
import "../components/overview/overview.css";
import "../components/stable-glass.css";
export default function StableWorkspace() {
  useStableFromLink();
  const barn = useBarnInventory();
  return (
    <div className="overview sg-page sg-overview">
      <WorkspaceHome barn={barn} />
      <DeferredBelowFold>
        <MyStableInvitations />
        <StableGate>
          <StableActivity barn={barn} />
        </StableGate>
      </DeferredBelowFold>
    </div>
  );
}

/** Keep invitations, feed, team messages, and tracker off the first workspace paint. */
function DeferredBelowFold({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let idle = 0;
    const start = () => setReady(true);
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(start, { timeout: 400 });
    else idle = window.setTimeout(start, 50);
    return () => {
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);
  if (!ready) {
    return (
      <section className="ws-below-skel gx-glass" role="status" aria-label="Loading stable updates">
        <span />
        <span />
        <span />
      </section>
    );
  }
  return <>{children}</>;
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
