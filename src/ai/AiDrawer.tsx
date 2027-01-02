import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import ExplainPanel from "./explain";
import ToolPanel from "./ToolPanel";
import { useAi } from "./context";
import { AI_INCLUDED_RUNS, AI_OVERAGE, AI_PRICE, hasSuite, toolById } from "./contract";
import { AI_UNLOCK } from "./homes";
import "./ai.css";

export default function AiDrawer() {
  const ai = useAi();
  const { pathname } = useLocation();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawer = ai.drawer;
  const closeDrawer = ai.closeDrawer;
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeDrawer, drawer]);
  useEffect(() => {
    if (!drawer) {
      setWaited(false);
      return;
    }
    if (ai.phase !== "idle" && ai.phase !== "loading") {
      setWaited(false);
      return;
    }
    const timer = window.setTimeout(() => setWaited(true), 8_000);
    return () => window.clearTimeout(timer);
  }, [ai.phase, drawer]);

  if (!drawer) return null;
  const entitled = hasSuite(ai.status);
  const onPage = pathname === "/ai" || pathname.startsWith("/billing");
  const tool = drawer.kind === "tool" ? drawer.tool : "barn-copilot";
  const prefill = drawer.kind === "tool" ? drawer.prefill : {};
  const onApply = drawer.kind === "tool" ? drawer.onApply : undefined;
  const title = drawer.kind === "explain" ? "Claiming value" : drawer.kind === "copilot" ? "Barn Copilot" : toolById(tool)?.label;

  return createPortal(
    <>
      <button type="button" className="ai-scrim" aria-label="Close Stayblz AI" onClick={ai.closeDrawer} />
      <aside className={`ai-drawer gx-glass gx-layer${tool === "race-briefing" ? " is-brief" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ai-drawer-head">
          <div className="ai-drawer-title">
            <p className="ai-micro">Stayblz AI</p>
            <h2 id={titleId}>{title}</h2>
            {ai.status?.complimentary ? <span className="ai-pill">Complimentary access</span> : null}
          </div>
          <button ref={closeRef} type="button" className="ai-quiet" onClick={ai.closeDrawer}>Close</button>
        </header>
        <div className="ai-drawer-body">
        {ai.phase === "idle" || ai.phase === "loading" ? (
          waited ? (
            <section className="ai-card">
              <p className="ai-status" role="alert">Stayblz AI is taking too long to open.</p>
              <button type="button" className="ai-quiet" onClick={() => { setWaited(false); ai.reload(); }}>Try again</button>
            </section>
          ) : (
            <p className="ai-status" role="status">Opening Stayblz AI…</p>
          )
        ) : ai.phase === "error" ? (
          <section className="ai-card">
            <p className="ai-status" role="alert">{ai.error || "Stayblz AI could not be opened."}</p>
            <button type="button" className="ai-quiet" onClick={() => ai.reload()}>Try again</button>
          </section>
        ) : ai.phase === "missing" || (ai.status && !ai.status.available && !ai.status.complimentary) ? (
          <section className="ai-card">
            <p className="ai-status">{ai.phase === "missing" ? "Stayblz AI isn't on this server yet." : "Stayblz AI isn't turned on yet."}</p>
          </section>
        ) : !entitled ? (
          <section className="ai-card">
            <p className="ai-micro">Stayblz AI</p>
            <p className="ai-price">{ai.status?.priceLabel || AI_PRICE}</p>
            <p className="ai-copy">
              {ai.status?.priceLabel || AI_PRICE} includes {ai.status?.includedRuns || AI_INCLUDED_RUNS} runs a month, then {ai.status?.overageLabel || AI_OVERAGE} a run. Cancel anytime.
            </p>
            {onPage ? (
              <p className="ai-copy">Use the agreement on this page to start.</p>
            ) : (
              <Link className="ai-go" to={AI_UNLOCK} onClick={ai.closeDrawer}>Unlock Stayblz AI</Link>
            )}
          </section>
        ) : drawer.kind === "explain" ? (
          <ExplainPanel
            key={`${drawer.request.endpoint}:${drawer.request.horseName}:${JSON.stringify(drawer.request.body)}`}
            request={drawer.request}
            onPayment={ai.goToBilling}
            onUsage={ai.noteUsage}
          />
        ) : (
          <ToolPanel
            key={`${tool}:${JSON.stringify(prefill)}`}
            tool={tool}
            prefill={prefill}
            configured={ai.status?.configured ?? null}
            onApply={onApply}
            onPayment={ai.goToBilling}
            onUsage={ai.noteUsage}
            inDrawer
          />
        )}
        </div>
      </aside>
    </>,
    document.body,
  );
}

export { AskStayblz } from "./StayblzAiOrb";
