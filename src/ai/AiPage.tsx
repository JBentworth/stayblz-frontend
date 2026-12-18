import { useSearchParams } from "react-router-dom";
import Paywall from "./Paywall";
import ToolPanel, { prefillFor } from "./ToolPanel";
import UsageMeter from "./UsageMeter";
import { useAi } from "./context";
import { hasSuite, toolById, type ToolId } from "./contract";
import "./ai.css";

export default function AiPage() {
  const ai = useAi();
  const [params, setParams] = useSearchParams();
  const selected = toolById(params.get("tool"))?.id ?? "barn-copilot";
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
    <div className="ai-page">
      <header className="ai-head">
        <p className="ai-micro">Stayblz</p>
        <div className="ai-title-row">
          <h1>Stayblz AI</h1>
          {status?.complimentary ? <span className="ai-pill">Complimentary access</span> : null}
        </div>
        {comingSoon ? null : <p className="ai-lede">Six workflows for the barn. You review every draft before it is saved or sent.</p>}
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
        </section>
      ) : null}
      {ai.phase === "ready" && status && !entitled && !showPending ? (
        <Paywall status={status} onUnlocked={ai.replaceStatus} onPayment={ai.goToBilling} />
      ) : null}
      {entitled && status ? (
        <>
          <UsageMeter status={status} usage={ai.usage} usageState={ai.usageState} />
          <ToolPanel
            key={selected}
            tool={selected}
            prefill={prefillFor(selected, params)}
            configured={status.configured}
            showTabs
            onTool={choose}
            onPayment={ai.goToBilling}
            onUsage={ai.noteUsage}
          />
        </>
      ) : null}
    </div>
  );
}
