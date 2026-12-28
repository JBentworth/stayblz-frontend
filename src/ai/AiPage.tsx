import { useSearchParams } from "react-router-dom";
import Paywall from "./Paywall";
import ToolPanel, { prefillFor } from "./ToolPanel";
import UsageMeter from "./UsageMeter";
import StayblzAiIcon from "./StayblzAiIcon";
import { useAi } from "./context";
import { HUB_TOOLS, hasSuite, toolById, type ToolId } from "./contract";
import "./ai.css";

const HUB_COPY: Record<(typeof HUB_TOOLS)[number], string> = {
  "note-to-invoice": "Turn a barn note into priced lines, then save a draft invoice.",
  "barn-copilot": "Ask from horses, entries, and invoices Stayblz already has.",
  "sale-hip": "Pick a cataloged hip and read the pedigree and sale history.",
  "stallion-match": "Pick a mare and compare ranked stallion matches.",
};

export default function AiPage() {
  const ai = useAi();
  const [params, setParams] = useSearchParams();
  const requested = toolById(params.get("tool"))?.id ?? null;
  const selected = requested === "listing" ? null : requested;
  const status = ai.status;
  const entitled = hasSuite(status);
  const showPending = Boolean(status && !status.available && !status.complimentary);
  const comingSoon = ai.phase === "missing" || (ai.phase === "ready" && showPending);

  function choose(tool: ToolId) {
    const next = new URLSearchParams(params);
    next.set("tool", tool);
    setParams(next, { replace: true });
  }

  return (
    <div className={`ai-page${selected === "race-briefing" ? " is-briefing" : ""}`}>
      <header className="ai-head">
        <p className="ai-micro">Stayblz</p>
        <div className="ai-title-row">
          <StayblzAiIcon size={34} />
          <h1>Stayblz AI</h1>
          {status?.complimentary ? <span className="ai-pill">Complimentary access</span> : null}
        </div>
        {comingSoon ? null : <p className="ai-lede">Four barn tools. You review every draft before it is saved. Race Briefing stays on the race page.</p>}
      </header>
      {ai.phase === "idle" || ai.phase === "loading" ? <p className="ai-status" role="status">Opening Stayblz AI…</p> : null}
      {comingSoon ? (
        <section className="ai-card gx-glass">
          <p className="ai-micro">Coming soon</p>
          <h2>Stayblz AI is on the way</h2>
          <p className="ai-copy">It will draft barn notes, sale reads, and race briefings for you to review. Nothing runs until it is turned on.</p>
        </section>
      ) : null}
      {ai.phase === "error" ? (
        <section className="ai-card gx-glass" role="alert">
          <h2>Stayblz AI didn't open</h2>
          <p className="ai-copy">{ai.error || "Stayblz AI could not be opened."}</p>
          <button type="button" className="ai-quiet" onClick={ai.reload}>Try again</button>
        </section>
      ) : null}
      {ai.phase === "ready" && status && !entitled && !showPending ? (
        <Paywall status={status} onUnlocked={ai.replaceStatus} onPayment={ai.goToBilling} />
      ) : null}
      {entitled && status ? (
        <>
          <UsageMeter status={status} usage={ai.usage} usageState={ai.usageState} compact={selected === "race-briefing"} />
          {selected ? (
            <>
              <button type="button" className="ai-quiet" onClick={() => setParams({}, { replace: true })}>All Stayblz AI tools</button>
              <ToolPanel
                key={selected}
                tool={selected}
                prefill={prefillFor(selected, params)}
                configured={status.configured}
                onPayment={ai.goToBilling}
                onUsage={ai.noteUsage}
              />
            </>
          ) : (
            <section className="ai-hub" aria-label="Stayblz AI tools">
              {HUB_TOOLS.map((id) => {
                const tool = toolById(id);
                if (!tool) return null;
                return (
                  <button key={id} type="button" className="ai-guide-card" onClick={() => choose(id)}>
                    <StayblzAiIcon size={28} />
                    <strong>{tool.label}</strong>
                    <span>{HUB_COPY[id]}</span>
                  </button>
                );
              })}
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
