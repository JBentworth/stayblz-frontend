import { useEffect, useState } from "react";
import { api } from "../../api";
import { outcomeLine, parsePlatformUsage, platformSummary, runCount, type PlatformUsage } from "../../ai/platformUsage";
import "../../ai/ai.css";

/** Owner view of Stayblz AI runs and follow-on counts. Members never see this page. */
export default function AiUsageAdmin() {
  const [platform, setPlatform] = useState<PlatformUsage | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<unknown>("/api/ai/usage", { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const next = parsePlatformUsage(body);
        setPlatform(next);
        setMissing(!next);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Stayblz AI usage could not be loaded.");
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Admin</div>
        <h1>Stayblz AI usage</h1>
        <p className="sub">Runs and accounts per feature this month, plus follow-on counts. Aggregates only.</p>
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {missing ? <p role="status">Platform usage is unavailable on this server.</p> : null}
      {platform ? (
        <section className="ai-card gx-glass" aria-labelledby="ai-platform-title">
          <h2 id="ai-platform-title">This month</h2>
          <p className="ai-copy">
            {platformSummary(platform.runs, platform.accounts)}
            {platform.creditsUsed != null ? ` · ${platform.creditsUsed} credits` : ""}
          </p>
          {platform.features.length ? (
            <ul className="ai-breakdown">
              {platform.features.map((row) => (
                <li key={row.feature}>
                  <span>
                    <strong>{row.label}</strong>
                    <small>
                      {row.accounts == null ? "Unavailable accounts" : `${row.accounts} ${row.accounts === 1 ? "account" : "accounts"}`} · {row.repeatAccounts == null ? "Unavailable repeat accounts" : `${row.repeatAccounts} repeat ${row.repeatAccounts === 1 ? "account" : "accounts"}`}
                    </small>
                    <small>{outcomeLine(row)}</small>
                  </span>
                  <span className="ai-num">{runCount(row.runs)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ai-status">No per-feature platform usage has been reported.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
