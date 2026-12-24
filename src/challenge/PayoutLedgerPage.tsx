import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchPayoutLedger, isAbortError } from "./api";
import { challengeUsesMock } from "./config";
import { money, moneyExact, ordinal } from "./format";
import type { PayoutLedger, StakeholderRole } from "./types";
import { DIVISION_LABELS } from "./types";
import "./challenge.css";

function statusLabel(value: string): string {
  if (value === "complete") return "Complete";
  if (value === "pending") return "Pending";
  return "Not started";
}

export default function PayoutLedgerPage() {
  const [ledger, setLedger] = useState<PayoutLedger | null>(null);
  const [error, setError] = useState("");
  const [showTrainer, setShowTrainer] = useState(false);
  const [showJockey, setShowJockey] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPayoutLedger(undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setLedger(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "The payout ledger could not be loaded.");
      });
    return () => controller.abort();
  }, []);

  const visible = (ledger?.stakeholders ?? []).filter((card) => {
    if (card.role === "trainer") return showTrainer;
    if (card.role === "jockey") return showJockey;
    return true;
  });

  const toggle = (role: StakeholderRole) => {
    if (role === "trainer") setShowTrainer((value) => !value);
    if (role === "jockey") setShowJockey((value) => !value);
  };

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Supreme Q Racing Challenge</p>
        <h1>Payout ledger</h1>
        <p className="sq-lede">Projected stakeholder shares for this quarter, with W-9 and Stripe Connect status.</p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <nav className="sq-subnav" aria-label="Challenge pages">
          <Link to="/challenge">Leaderboard</Link>
          <Link to="/challenge/nominate">Nominate</Link>
          <Link to="/challenge/payouts">Payout ledger</Link>
        </nav>
        <div className="sq-choice-row">
          <button type="button" className={`sq-choice${showTrainer ? " is-on" : ""}`} onClick={() => toggle("trainer")}>
            {showTrainer ? "Hide Trainer" : "Show Trainer"}
          </button>
          <button type="button" className={`sq-choice${showJockey ? " is-on" : ""}`} onClick={() => toggle("jockey")}>
            {showJockey ? "Hide Jockey" : "Show Jockey"}
          </button>
        </div>
      </header>

      {error ? <p className="sq-error">{error}</p> : null}
      {!ledger && !error ? <p className="sq-loading">Loading payout ledger…</p> : null}

      {ledger ? (
        <>
          <p className="sq-pool-sub sq-ledger-status">
            {ledger.quarter} · {ledger.payoutStatus}
          </p>
          <div className="sq-stake-grid">
            {visible.map((card) => (
              <article key={card.role} className="sq-stake-card">
                <p className="sq-pool-label">{card.label}</p>
                <p className="sq-stake-pct">{card.payoutPct}%</p>
                <p>
                  Projected <strong className="sq-emerald">{moneyExact(card.projectedAmount)}</strong>
                </p>
                <p>
                  Disbursed <strong>{money(card.disbursedAmount)}</strong>
                </p>
                <p className={`sq-status sq-status-${card.w9Status === "complete" ? "ok" : "warn"}`}>W-9 {statusLabel(card.w9Status)}</p>
                <p className={`sq-status sq-status-${card.stripeConnectStatus === "complete" ? "ok" : "warn"}`}>
                  Stripe Connect {statusLabel(card.stripeConnectStatus)}
                </p>
              </article>
            ))}
          </div>
          <ol className="sq-rows">
            {ledger.horses.map((horse) => (
              <li key={horse.horseId} className="sq-panel">
                <strong>
                  {horse.horseName} · {DIVISION_LABELS[horse.division]} · {ordinal(horse.rank)}
                </strong>
                <p className="sq-pool-sub">
                  Award {moneyExact(horse.totalAward)} · Owner {moneyExact(horse.ownerShare)} · Breeder {moneyExact(horse.breederShare)} ·
                  Stallion {moneyExact(horse.stallionShare)}
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  );
}
