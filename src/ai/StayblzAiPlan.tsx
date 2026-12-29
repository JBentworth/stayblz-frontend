import { useSearchParams } from "react-router-dom";
import Paywall from "./Paywall";
import UsageMeter from "./UsageMeter";
import { useAiOptional } from "./context";
import { hasSuite } from "./contract";
import { usageNearLimit } from "./usageNearLimit";
import { isNativeStayblzApp } from "../lib/native-app";
import "./ai.css";

/** Stayblz AI consent, payment, and near-limit usage. This is not a tool hub. */
export default function StayblzAiPlan() {
  const ai = useAiOptional();
  const [params] = useSearchParams();
  const wanted = params.get("stayblzAi") === "1";
  if (!ai) return null;
  const status = ai.status;
  const entitled = hasSuite(status);
  const showPending = Boolean(status && !status.available && !status.complimentary);
  if (ai.phase === "missing" || (ai.phase === "ready" && showPending)) {
    if (!wanted) return null;
    return (
      <section className="ai-card gx-glass" aria-labelledby="ai-plan-soon">
        <p className="ai-micro">Stayblz AI</p>
        <h2 id="ai-plan-soon">Stayblz AI is on the way</h2>
        <p className="ai-copy">Nothing runs until it is turned on.</p>
      </section>
    );
  }
  if (ai.phase === "error" && wanted) {
    return (
      <section className="ai-card gx-glass" role="alert">
        <h2>Stayblz AI didn't open</h2>
        <p className="ai-copy">{ai.error || "Stayblz AI could not be opened."}</p>
        <button type="button" className="ai-quiet" onClick={ai.reload}>Try again</button>
      </section>
    );
  }
  if (ai.phase === "ready" && status && !entitled && !showPending) {
    if (!wanted) return null;
    if (isNativeStayblzApp()) {
      return (
        <section className="ai-card gx-glass" aria-labelledby="ai-plan-app">
          <p className="ai-micro">Stayblz AI</p>
          <h2 id="ai-plan-app">Stayblz AI</h2>
          <p className="ai-copy">Stayblz AI unlock stays on the website. This app does not show a purchase screen.</p>
        </section>
      );
    }
    return (
      <div className="ai-page" id="stayblz-ai">
        <Paywall status={status} onUnlocked={ai.replaceStatus} onPayment={ai.goToBilling} />
      </div>
    );
  }
  if (entitled && status && usageNearLimit(ai.usage, status)) {
    return <UsageMeter status={status} usage={ai.usage} usageState={ai.usageState} compact />;
  }
  return null;
}
