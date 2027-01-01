import { Navigate, useSearchParams } from "react-router-dom";
import Paywall from "./Paywall";
import ToolPanel, { prefillFor } from "./ToolPanel";
import UsageMeter from "./UsageMeter";
import StayblzAiIcon from "./StayblzAiIcon";
import { useAi } from "./context";
import { hasSuite } from "./contract";
import { aiHomeFromSearch } from "./homes";
import { usageNearLimit } from "./usageNearLimit";
import "./ai.css";

/** Stallion Match keeps its old deep link. Bare `/ai` opens the Stayblz AI panel. */
export default function AiPage() {
  const ai = useAi();
  const [params] = useSearchParams();
  const tool = params.get("tool");
  if (tool !== "stallion-match") {
    return <Navigate to={aiHomeFromSearch(params.toString())} replace />;
  }

  const status = ai.status;
  const entitled = hasSuite(status);
  const showPending = Boolean(status && !status.available && !status.complimentary);
  const comingSoon = ai.phase === "missing" || (ai.phase === "ready" && showPending);

  return (
    <div className="ai-page">
      <header className="ai-head">
        <p className="ai-micro">Stayblz</p>
        <div className="ai-title-row">
          <StayblzAiIcon size={34} />
          <h1>Stallion Match</h1>
          {status?.complimentary ? <span className="ai-pill">Complimentary access</span> : null}
        </div>
        <p className="ai-lede">Pick a mare and compare ranked stallion matches. Mating notes are not a breeding recommendation.</p>
      </header>
      {ai.phase === "idle" || ai.phase === "loading" ? <p className="ai-status" role="status">Opening Stallion Match…</p> : null}
      {comingSoon ? (
        <section className="ai-card gx-glass">
          <p className="ai-micro">Coming soon</p>
          <h2>Stayblz AI is on the way</h2>
          <p className="ai-copy">Nothing runs until it is turned on.</p>
        </section>
      ) : null}
      {ai.phase === "error" ? (
        <section className="ai-card gx-glass" role="alert">
          <h2>Stallion Match didn't open</h2>
          <p className="ai-copy">{ai.error || "Stayblz AI could not be opened."}</p>
          <button type="button" className="ai-quiet" onClick={ai.reload}>Try again</button>
        </section>
      ) : null}
      {ai.phase === "ready" && status && !entitled && !showPending ? (
        <Paywall status={status} onUnlocked={ai.replaceStatus} onPayment={ai.goToBilling} />
      ) : null}
      {entitled && status ? (
        <>
          {usageNearLimit(ai.usage, status) ? (
            <UsageMeter status={status} usage={ai.usage} usageState={ai.usageState} compact />
          ) : null}
          <ToolPanel
            tool="stallion-match"
            prefill={prefillFor("stallion-match", params)}
            configured={status.configured}
            onPayment={ai.goToBilling}
            onUsage={ai.noteUsage}
          />
        </>
      ) : null}
    </div>
  );
}
