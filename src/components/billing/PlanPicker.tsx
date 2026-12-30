import { useEffect, useState } from "react";
import { platformPlansApi, type PlanKey, type PlanStatus } from "./platformPlansApi";
import UsageMeter from "./UsageMeter";
import CapPrompt from "./CapPrompt";

export default function PlanPicker() {
  const [data, setData] = useState<PlanStatus | null>(null);
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      setData(await platformPlansApi.status());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Plans couldn't be loaded.");
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function choose(plan: PlanKey, confirm = false) {
    setBusy(plan);
    setError("");
    try {
      const result = await platformPlansApi.checkout({ plan, interval, confirm });
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      setNotice(plan === "free" ? "You are on the Free plan." : "Plan updated.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The plan couldn't be started.");
    } finally {
      setBusy("");
    }
  }

  if (!data) return <p role="status">{error || "Loading plans…"}</p>;

  const capped = data.usage.texts.atCap || data.usage.ai.atCap || data.usage.video.atCap;

  return (
    <div className="bl-plans-v2">
      {data.needsPlanConfirm ? (
        <section className="bl-card gx-glass" aria-labelledby="bl-confirm-plan">
          <h2 id="bl-confirm-plan">Confirm your plan</h2>
          <p>
            You approved an earlier Stayblz price. Nothing has been charged. Choose {data.suggestedPlan === "barn" ? "Barn" : "Pro"} to start a paid plan, or stay on Free.
          </p>
          <div className="bl-actions">
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void choose(data.suggestedPlan === "barn" ? "barn" : "pro", true)}>
              Confirm {data.suggestedPlan === "barn" ? "Barn" : "Pro"}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!!busy}
              onClick={() => {
                void platformPlansApi.dismiss().then(load);
              }}
            >
              Not now
            </button>
          </div>
        </section>
      ) : null}

      {capped ? <CapPrompt message="Upgrade to keep sending texts or using Stayblz AI this month." /> : null}

      <section className="bl-card gx-glass" aria-labelledby="bl-usage-title">
        <h2 id="bl-usage-title">This month</h2>
        <p className="bl-muted">{data.usage.periodLabel}</p>
        <UsageMeter meter={data.usage.texts} />
        <UsageMeter meter={data.usage.ai} />
        <UsageMeter meter={data.usage.video} />
      </section>

      <section aria-labelledby="bl-pick-plan">
        <div className="bl-card-head">
          <h2 id="bl-pick-plan">Choose a plan</h2>
          <div className="bl-seg" role="group" aria-label="Billing period">
            <button type="button" className={interval === "month" ? "is-on" : ""} aria-pressed={interval === "month"} onClick={() => setInterval("month")}>
              Monthly
            </button>
            <button type="button" className={interval === "year" ? "is-on" : ""} aria-pressed={interval === "year"} onClick={() => setInterval("year")}>
              Yearly
            </button>
          </div>
        </div>
        {error ? (
          <p className="bl-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="bl-ok" role="status">
            {notice}
          </p>
        ) : null}
        <div className="bl-grid">
          {data.catalog.plans.map((plan) => {
            const current = data.plan === plan.key;
            const price = interval === "year" && plan.yearlyLabel ? plan.yearlyLabel : plan.monthlyLabel;
            const per = interval === "year" && plan.yearlyLabel ? "a year" : "a month";
            return (
              <article key={plan.key} className={`bl-card gx-glass bl-plan${current ? " is-current" : ""}`}>
                <span className="bl-kicker">{current ? "Current plan" : plan.name}</span>
                <h3>{plan.name}</h3>
                <div className="bl-plan-price">
                  {price}
                  <span>{per}</span>
                </div>
                {interval === "year" && plan.yearlyNote ? <p className="bl-muted">{plan.yearlyNote}</p> : null}
                <p>{plan.summary}</p>
                <ul>
                  {plan.features.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {current ? (
                  <button
                    type="button"
                    className="btn btn-quiet"
                    disabled={!!busy}
                    onClick={() => {
                      setBusy("portal");
                      void platformPlansApi
                        .portal()
                        .then((portal) => window.location.assign(portal.url))
                        .catch((e) => setError(e instanceof Error ? e.message : "The billing page couldn't be opened."))
                        .finally(() => setBusy(""));
                    }}
                  >
                    Manage plan
                  </button>
                ) : (
                  <button type="button" className={plan.key === "barn" ? "btn btn-primary" : "btn btn-quiet"} disabled={!!busy} onClick={() => void choose(plan.key, data.needsPlanConfirm)}>
                    {busy === plan.key ? "Starting…" : plan.key === "free" ? "Use Free" : `Choose ${plan.name}`}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
