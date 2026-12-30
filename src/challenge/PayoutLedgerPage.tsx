import { useEffect, useMemo, useState } from "react";
import ChallengeBreedToggle from "./ChallengeBreedToggle";
import ChallengeSubnav from "./ChallengeSubnav";
import { PROGRAM_BREED_NAMES } from "./breed";
import { useChallengeBreed } from "./useChallengeBreed";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import { fetchChallengeConfig, fetchMySlots, fetchNominationCatalog, fetchPayoutLedger, isAbortError } from "./api";
import { foundingStallionSlots, stallionsAreUncapped } from "./foundingSlots";
import { poolSplitCopy } from "./poolSplit";
import AdminFeeControls from "./AdminFeeControls";
import AdminVerificationReview from "./AdminVerificationReview";
import AdminW9Review from "./AdminW9Review";
import MyStallionSlots from "./MyStallionSlots";
import { challengeUsesMock } from "./config";
import { moneyExact, ordinal } from "./format";
import OwnershipVerifyPanel from "./OwnershipVerifyPanel";
import { connectStatusLabel, ownershipPill, payoutStatusLabel, STAKEHOLDER_ROLE_LABEL } from "./ownershipUi";
import W9PayoutReadiness from "./W9PayoutReadiness";
import { w9Pill } from "./w9Ui";
import type { ChallengeConfig, MyStallionSlot, NominationCatalog, OwnershipStatus, PayoutLedger, StakeholderRole } from "./types";
import { DIVISION_LABELS } from "./types";
import "./challenge.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

function cardOwnership(statuses: OwnershipStatus[]): OwnershipStatus {
  if (statuses.includes("rejected")) return "rejected";
  if (statuses.includes("pending_verification") || statuses.includes("unverified") || statuses.length === 0) return "pending_verification";
  return "verified";
}

export default function PayoutLedgerPage() {
  const { user } = useAuth();
  const isAdmin = canUse(user, "admin");
  const mockMode = challengeUsesMock();
  const { breed, setBreed } = useChallengeBreed();
  const [ledger, setLedger] = useState<PayoutLedger | null>(null);
  const [catalog, setCatalog] = useState<NominationCatalog | null>(null);
  const [config, setConfig] = useState<ChallengeConfig | null>(null);
  const [mySlots, setMySlots] = useState<MyStallionSlot[]>([]);
  const [error, setError] = useState("");
  const [showTrainer, setShowTrainer] = useState(false);
  const [showJockey, setShowJockey] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const adminVisible = isAdmin || (mockMode && showAdmin);

  const reload = () => setReloadKey((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchPayoutLedger(undefined, controller.signal, breed),
      fetchNominationCatalog(controller.signal),
      fetchMySlots(controller.signal),
      fetchChallengeConfig(controller.signal, breed),
    ])
      .then(([nextLedger, nextCatalog, nextSlots, nextConfig]) => {
        if (controller.signal.aborted) return;
        setLedger(nextLedger);
        setCatalog(nextCatalog);
        setMySlots(nextSlots.slots.filter((slot) => (slot.breed || "QH") === breed));
        setConfig(nextConfig);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "The payout ledger could not be loaded.");
      });
    return () => controller.abort();
  }, [reloadKey, breed]);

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
        label: STAKEHOLDER_ROLE_LABEL[role],
        projected,
        disbursed,
        connectStatus: sample?.connectStatus ?? "not_configured",
        w9Status: sample?.w9Status ?? "not_started",
        ownershipStatus: cardOwnership(rows.map((row) => row.ownershipStatus)),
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
      <div className="sq-payout-shell">
      <header className="sq-hero sq-span-all">
        <p className="sq-kicker">Stayblz Racing Challenge</p>
        <h1>Payout ledger</h1>
        <p className="sq-lede">
          Stakeholder amounts for this quarter, with ownership verification, W-9, and Challenge Connect status. Awards stay held until the related party is verified. Challenge payout onboarding stays in Stripe test mode until it is approved.
          {" "}
          {poolSplitCopy(config?.pursePoolSplit, config?.adminReserveSplit)}. This ledger is for the {PROGRAM_BREED_NAMES[breed]} program only.
          Founding {foundingStallionSlots(config)} slots lock the renewal rate
          {stallionsAreUncapped(config) ? "; stallion enrollment stays open past that wave" : ""}.
        </p>
        {mockMode ? <p className="sq-mock-pill">Mock live data</p> : null}
        <ChallengeSubnav breed={breed} />
        <ChallengeBreedToggle breed={breed} onChange={setBreed} />
        <div className="sq-choice-row">
          <button type="button" className={`sq-choice${showTrainer ? " is-on" : ""}`} onClick={() => setShowTrainer((value) => !value)}>
            {showTrainer ? "Hide Trainer" : "Show Trainer"}
          </button>
          <button type="button" className={`sq-choice${showJockey ? " is-on" : ""}`} onClick={() => setShowJockey((value) => !value)}>
            {showJockey ? "Hide Jockey" : "Show Jockey"}
          </button>
          <button type="button" className="sq-primary" onClick={() => setVerifyOpen(true)}>
            Verify ownership / role
          </button>
          {mockMode && !isAdmin ? (
            <button type="button" className={`sq-choice${showAdmin ? " is-on" : ""}`} onClick={() => setShowAdmin((value) => !value)}>
              {showAdmin ? "Hide admin review" : "Show admin review"}
            </button>
          ) : null}
        </div>
      </header>

      {error ? <p className="sq-error sq-span-all">{error}</p> : null}
      {!ledger && !error ? <p className="sq-loading sq-span-all">Loading payout ledger…</p> : null}

      <W9PayoutReadiness ledger={ledger} onChanged={reload} />
      <MyStallionSlots slots={mySlots} onChanged={reload} />

      {ledger ? (
        <div className="sq-payout-main">
          <p className="sq-pool-sub sq-ledger-status">{ledger.quarter}</p>
          <div className="sq-stake-grid">
            {visible.map((card) => {
              const pill = ownershipPill(card.ownershipStatus);
              return (
                <article key={card.role} className="sq-stake-card">
                  <p className="sq-pool-label">{card.label}</p>
                  <p>
                    Projected <strong className="sq-emerald">{moneyExact(card.projected)}</strong>
                  </p>
                  <p>
                    Disbursed <strong>{moneyExact(card.disbursed)}</strong>
                  </p>
                  <div className="sq-pill-row">
                    <span className={`sq-pill sq-pill-${pill.tone}`}>{pill.text}</span>
                    <span className={`sq-pill sq-pill-${w9Pill(card.w9Status).tone}`}>{w9Pill(card.w9Status).text}</span>
                    <span className={`sq-pill sq-pill-${card.connectStatus === "ready" ? "ok" : "warn"}`}>
                      {connectStatusLabel(card.connectStatus)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
          <ol className="sq-rows">
            {ledger.horses.map((horse) => (
              <li key={horse.payoutId || horse.horseId} className="sq-panel">
                <div className="sq-pill-row">
                  <strong>
                    {horse.horseName} · {DIVISION_LABELS[horse.division]} · {ordinal(horse.rank)}
                  </strong>
                  <HorsePedigreeLine horse={horse} />
                  <span className={`sq-pill sq-pill-${horse.payoutStatus === "disbursed" ? "ok" : horse.payoutStatus === "pending_verification" ? "warn" : "warn"}`}>
                    {payoutStatusLabel(horse.payoutStatus)}
                  </span>
                </div>
                <p className="sq-pool-sub">
                  Projected {moneyExact(horse.projectedAmount)} · Disbursed {moneyExact(horse.disbursedAmount)}
                </p>
                <ul className="sq-stake-rows">
                  {horse.stakeholders
                    .filter((item) => (item.role === "trainer" ? showTrainer : item.role === "jockey" ? showJockey : true))
                    .map((item) => {
                      const pill = ownershipPill(item.ownershipStatus);
                      return (
                        <li key={`${horse.horseId}-${item.role}`} className="sq-stake-row">
                          <div className="sq-pill-row">
                            <strong>{STAKEHOLDER_ROLE_LABEL[item.role]}</strong>
                            <span className={`sq-pill sq-pill-${pill.tone}`}>{pill.text}</span>
                            <span className={`sq-pill sq-pill-${w9Pill(item.w9Status).tone}`}>{w9Pill(item.w9Status).text}</span>
                            <span className={`sq-pill sq-pill-${item.connectStatus === "ready" ? "ok" : "warn"}`}>
                              {connectStatusLabel(item.connectStatus)}
                            </span>
                          </div>
                          <p className="sq-pool-sub">
                            {moneyExact(item.projectedAmount)} projected · {moneyExact(item.disbursedAmount)} disbursed
                          </p>
                        </li>
                      );
                    })}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {adminVisible ? (
        <div className="sq-payout-admin">
          <AdminFeeControls onSaved={reload} />
          <AdminVerificationReview onReviewed={reload} />
          <AdminW9Review onReviewed={reload} />
        </div>
      ) : null}

      <OwnershipVerifyPanel
        open={verifyOpen}
        ledger={ledger}
        catalog={catalog}
        onClose={() => setVerifyOpen(false)}
        onSubmitted={reload}
      />
      </div>
    </div>
  );
}
