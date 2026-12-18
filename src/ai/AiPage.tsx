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
        <p className="ai-lede">Six workflows for the barn. You review every draft before it is saved or sent.</p>
      </header>
      {ai.phase === "idle" || ai.phase === "loading" ? <p className="ai-status" role="status">Opening Stayblz AI…</p> : null}
      {ai.phase === "error" ? (
        <section className="ai-card gx-glass" role="alert">
          <h2>Stayblz AI didn't open</h2>
          <p className="ai-copy">{ai.error}</p>
          <button type="button" className="ai-quiet" onClick={ai.reload}>Try again</button>
        </section>
      ) : null}
      {ai.phase === "missing" ? (
        <section className="ai-card gx-glass">
          <h2>Stayblz AI isn't on this server yet</h2>
          <p className="ai-copy">The hub stays empty until the Stayblz AI routes are published. No sample answers are shown.</p>
        </section>
      ) : null}
      {ai.phase === "ready" && showPending ? (
        <section className="ai-card gx-glass">
          <h2>Stayblz AI isn't turned on yet</h2>
          <p className="ai-copy">Stayblz hasn't opened Stayblz AI on this account. The plan appears here when it does. No sample answers are shown.</p>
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
