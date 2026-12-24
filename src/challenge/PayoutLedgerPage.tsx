import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchPayoutLedger, isAbortError } from "./api";
import { challengeUsesMock } from "./config";
import { moneyExact, ordinal } from "./format";
import type { PayoutLedger, StakeholderRole } from "./types";
import { DIVISION_LABELS } from "./types";
import "./challenge.css";

const ROLE_LABEL: Record<StakeholderRole, string> = {
  owner: "Owner",
  breeder: "Breeder",
  stallion: "Stallion Owner",
  trainer: "Trainer",
  jockey: "Jockey",
};

function statusWords(value: string): string {
  return value.replace(/_/g, " ");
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

  const cards = useMemo(() => {
    const roles: StakeholderRole[] = ["owner", "breeder", "stallion", "trainer", "jockey"];
    return roles.map((role) => {
      const rows = (ledger?.horses ?? []).flatMap((horse) =>
        horse.stakeholders.filter((item) => item.role === role).map((item) => ({ ...item, payoutStatus: horse.payoutStatus })),
      );
      const projected = rows.reduce((sum, row) => sum + row.projectedAmount, 0);
      const disbursed = rows.reduce((sum, row) => sum + row.disbursedAmount, 0);
      const sample = rows[0];
      return {
        role,
        label: ROLE_LABEL[role],
        projected,
        disbursed,
        connectStatus: sample?.connectStatus ?? "not_configured",
        w9Status: sample?.w9Status ?? "not_started",
      };
    });
  }, [ledger]);

  const visible = cards.filter((card) => {
    if (card.role === "trainer") return showTrainer;
    if (card.role === "jockey") return showJockey;
    return true;
  });

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Supreme Q Racing Challenge</p>
        <h1>Payout ledger</h1>
        <p className="sq-lede">Stakeholder amounts for this quarter, with W-9 and Connect status from the payout ledger.</p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <nav className="sq-subnav" aria-label="Challenge pages">
          <Link to="/challenge">Leaderboard</Link>
          <Link to="/challenge/nominate">Nominate</Link>
          <Link to="/challenge/payouts">Payout ledger</Link>
        </nav>
        <div className="sq-choice-row">
          <button type="button" className={`sq-choice${showTrainer ? " is-on" : ""}`} onClick={() => setShowTrainer((value) => !value)}>
            {showTrainer ? "Hide Trainer" : "Show Trainer"}
          </button>
          <button type="button" className={`sq-choice${showJockey ? " is-on" : ""}`} onClick={() => setShowJockey((value) => !value)}>
            {showJockey ? "Hide Jockey" : "Show Jockey"}
          </button>
        </div>
      </header>

      {error ? <p className="sq-error">{error}</p> : null}
      {!ledger && !error ? <p className="sq-loading">Loading payout ledger…</p> : null}

      {ledger ? (
        <>
          <p className="sq-pool-sub sq-ledger-status">{ledger.quarter}</p>
          <div className="sq-stake-grid">
            {visible.map((card) => (
              <article key={card.role} className="sq-stake-card">
                <p className="sq-pool-label">{card.label}</p>
                <p>
                  Projected <strong className="sq-emerald">{moneyExact(card.projected)}</strong>
                </p>
                <p>
                  Disbursed <strong>{moneyExact(card.disbursed)}</strong>
                </p>
                <p className={`sq-status sq-status-${card.w9Status === "complete" ? "ok" : "warn"}`}>W-9 {statusWords(card.w9Status)}</p>
                <p className={`sq-status sq-status-${card.connectStatus === "ready" ? "ok" : "warn"}`}>
                  Connect {statusWords(card.connectStatus)}
                </p>
              </article>
            ))}
          </div>
          <ol className="sq-rows">
            {ledger.horses.map((horse) => (
              <li key={horse.payoutId || horse.horseId} className="sq-panel">
                <strong>
                  {horse.horseName} · {DIVISION_LABELS[horse.division]} · {ordinal(horse.rank)} · {horse.payoutStatus}
                </strong>
                <p className="sq-pool-sub">
                  Projected {moneyExact(horse.projectedAmount)} · Disbursed {moneyExact(horse.disbursedAmount)}
                  {horse.stakeholders
                    .map((item) => ` · ${ROLE_LABEL[item.role]} ${moneyExact(item.projectedAmount)} / ${moneyExact(item.disbursedAmount)}`)
                    .join("")}
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  );
}
