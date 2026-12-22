import { useEffect, useState } from "react";
import { api } from "../../api";

type Report = {
  overall?: { shown: number; purchased: number; conversion: number; revenueCents: number };
  plans?: { plan: string; priceCents: number; purchased: number; revenueCents: number }[];
  value?: {
    averageFreeAnalyses: number;
    hitFreeLimitShare: number;
    medianHookedAtFree: number | null;
    medianSecondSessionAtFree: number | null;
    shares: number;
    saves: number;
  };
  winback?: { sent: number; opened: number; returned: number; purchased: number };
};

export default function HipAiPaywallAdmin() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<Report>("/api/admin/hip-ai-paywall")
      .then(setReport)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The hip metrics could not be loaded."));
  }, []);

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Admin</div>
        <h1>Hip AI metrics</h1>
        <p className="sub">Paywall conversion, value, and win-back. Aggregates only.</p>
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {report?.overall ? (
        <p>
          Shown {report.overall.shown}. Purchased {report.overall.purchased}. Conversion {(report.overall.conversion * 100).toFixed(1)}%.
        </p>
      ) : null}
      <ul>
        {(report?.plans ?? []).map((plan) => (
          <li key={plan.plan}>
            {plan.plan}: {plan.purchased} · ${(plan.revenueCents / 100).toFixed(2)}
          </li>
        ))}
      </ul>
      {report?.value ? (
        <p>
          Average free analyses {report.value.averageFreeAnalyses}. Hit the free limit {(report.value.hitFreeLimitShare * 100).toFixed(1)}%. Median
          analyses before a later-day return {report.value.medianHookedAtFree ?? "—"}. Median analyses before a second session{" "}
          {report.value.medianSecondSessionAtFree ?? "—"}. Shares {report.value.shares}. Saves {report.value.saves}.
        </p>
      ) : null}
      {report?.winback ? (
        <p>
          Win-back sent {report.winback.sent}, opened {report.winback.opened}, returned {report.winback.returned}, purchased {report.winback.purchased}.
        </p>
      ) : null}
    </div>
  );
}
