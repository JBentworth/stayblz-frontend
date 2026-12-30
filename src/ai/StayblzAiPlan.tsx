import { useSearchParams } from "react-router-dom";
import Paywall from "./Paywall";
import UsageMeter from "./UsageMeter";
import { useAiOptional } from "./context";
import { hasSuite } from "./contract";
import { usageNearLimit } from "./usageNearLimit";
import { isNativeStayblzApp } from "../lib/native-app";
import { buyAppleProduct, usesApplePurchases } from "../lib/appleIap";
import { useState } from "react";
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
    if (isNativeStayblzApp() && !usesApplePurchases()) {
      return (
        <section className="ai-card gx-glass" aria-labelledby="ai-plan-app">
          <p className="ai-micro">Stayblz AI</p>
          <h2 id="ai-plan-app">Stayblz AI</h2>
          <p className="ai-copy">This isn't available in the app.</p>
        </section>
      );
    }
    if (usesApplePurchases()) {
      return <AppleAiBuy onUnlocked={() => ai.reload()} />;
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

function AppleAiBuy({ onUnlocked }: { onUnlocked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="ai-card gx-glass" aria-labelledby="ai-plan-apple">
      <p className="ai-micro">Stayblz AI</p>
      <h2 id="ai-plan-apple">Stayblz AI</h2>
      <p className="ai-copy">Stayblz AI is $19/month through the App Store. Extra runs stay included up to the monthly allowance.</p>
      <button
        type="button"
        className="ai-go"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError("");
          void buyAppleProduct("stayblz_ai_monthly")
            .then(() => onUnlocked())
            .catch((reason) => setError(reason instanceof Error ? reason.message : "The App Store purchase didn't finish."))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? "Waiting for Apple…" : "Subscribe with Apple"}
      </button>
      {error ? <p className="ai-alert" role="alert">{error}</p> : null}
    </section>
  );
}
