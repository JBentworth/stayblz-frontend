import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchChallengeConfig, fetchMySignatures, fetchNominationCatalog, fetchSlotScarcity, isAbortError, submitChallengeSignature, submitNomination } from "./api";
import ChallengeSignaturePad from "./ChallengeSignaturePad";
import { challengeErrorCode, challengeErrorStatus } from "./errors";
import { challengeUsesMock } from "./config";
import { money } from "./format";
import { MOCK_FEES, nominationFee } from "./mockStage3";
import { matchCatalogHorse, matchCatalogSlot, parseNominateQuery } from "./nominateQuery";
import { NOMINATION_AGREEMENT_VERSION, STALLION_ENROLLMENT_VERSION, type ChallengeSignatureDraft } from "./signatureUi";
import { stallionSlotFillPct } from "./stallionCap";
import { US_STATES, isExcludedState, stateExcludedMessage } from "./states";
import type { AgeCategory, ChallengeConfig, ChallengeSignature, NominateCheckout, NominationCatalog, NominationCatalogHorse, SlotScarcity } from "./types";
import { isNominateWaitlist } from "./types";
import "./challenge.css";

const STEPS = ["Kind", "Details", "Cart", "E-sign", "Checkout"] as const;

function firstEligibleHorse(catalog: NominationCatalog | null): NominationCatalogHorse | null {
  return catalog?.horses.find((horse) => horse.eligibleToNominate) ?? catalog?.horses[0] ?? null;
}

export default function NominationPage() {
  const [params] = useSearchParams();
  const query = useMemo(() => parseNominateQuery(params), [params]);
  const [slots, setSlots] = useState<SlotScarcity | null>(null);
  const [config, setConfig] = useState<ChallengeConfig | null>(null);
  const [catalog, setCatalog] = useState<NominationCatalog | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<"offspring" | "stallion_slot">("offspring");
  const [horseId, setHorseId] = useState("");
  const [sireSlotId, setSireSlotId] = useState("");
  const [damName, setDamName] = useState("");
  const [foalYear, setFoalYear] = useState(2026);
  const [ageCategory, setAgeCategory] = useState<AgeCategory>("weanling");
  const [pendingPapers, setPendingPapers] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [stallionName, setStallionName] = useState("");
  const [equibaseSireId, setEquibaseSireId] = useState("");
  const [autoPay, setAutoPay] = useState(true);
  const [signature, setSignature] = useState<ChallengeSignature | null>(null);
  const [result, setResult] = useState<NominateCheckout | null>(null);
  const [waitlistNote, setWaitlistNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [queryNote, setQueryNote] = useState("");
  const [nominatedHorse, setNominatedHorse] = useState<NominationCatalogHorse | null>(null);
  const [preselectedName, setPreselectedName] = useState("");
  const [participantState, setParticipantState] = useState("");
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [complianceNote, setComplianceNote] = useState("");

  const fees = config ?? MOCK_FEES;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchSlotScarcity(controller.signal),
      fetchChallengeConfig(controller.signal),
      fetchNominationCatalog(controller.signal),
      fetchMySignatures(controller.signal),
    ])
      .then(([nextSlots, nextConfig, nextCatalog, nextSignatures]) => {
        const existing = nextSignatures.signatures.find((row) =>
          query.kind === "stallion_slot" ? row.documentType === "stallion_enrollment" : row.documentType === "nomination_agreement",
        );
        if (existing) setSignature(existing);
        if (controller.signal.aborted) return;
        setSlots(nextSlots);
        setConfig(nextConfig);
        setCatalog(nextCatalog);
        setQueryNote("");
        setNominatedHorse(null);
        setPreselectedName("");

        if (query.kind === "stallion_slot") {
          setKind("stallion_slot");
          if (query.stallionName) setStallionName(query.stallionName);
          const slot = matchCatalogSlot(nextCatalog, query.sireSlotId, query.stallionName);
          if (slot) {
            setSireSlotId(slot.sireSlotId);
            if (!query.stallionName) setStallionName(slot.stallionName);
            if (slot.equibaseSireId) setEquibaseSireId(slot.equibaseSireId);
          }
          setStep(1);
          return;
        }

        const requested = query.horseId ? matchCatalogHorse(nextCatalog, query.horseId) : null;
        if (query.horseId && !requested) {
          setHorseId("");
          setQueryNote("This horse is not in your current nomination list. Choose a horse below, or add it to My horses first.");
          const slot = matchCatalogSlot(nextCatalog, query.sireSlotId) ?? nextCatalog.slots[0] ?? null;
          if (slot) setSireSlotId(slot.sireSlotId);
          setKind("offspring");
          setStep(1);
          return;
        }
        if (requested?.alreadyNominated) {
          setNominatedHorse(requested);
          setHorseId(requested.horseId);
          return;
        }
        if (requested && !requested.eligibleToNominate) {
          setHorseId(requested.horseId);
          setQueryNote(`${requested.horseName} is not eligible to nominate this quarter.`);
          setKind("offspring");
          setStep(1);
          return;
        }

        const horse = requested ?? firstEligibleHorse(nextCatalog);
        if (horse) {
          setHorseId(horse.horseId);
          setDamName(horse.damName ?? "");
          setFoalYear(horse.foalYear ?? 2026);
          setAgeCategory(horse.ageCategory ?? "weanling");
          setRegistrationNumber(horse.registrationNumber ?? "");
          setPendingPapers(!horse.registrationNumber);
          if (requested) {
            setPreselectedName(horse.horseName);
            setKind("offspring");
            setStep(1);
          }
        }
        const slot =
          matchCatalogSlot(nextCatalog, query.sireSlotId, horse?.sireName) ?? nextCatalog.slots[0] ?? null;
        if (slot) setSireSlotId(slot.sireSlotId);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nomination could not be opened.");
      });
    return () => controller.abort();
  }, [query.horseId, query.kind, query.sireSlotId, query.stallionName]);

  const selectedHorse = catalog?.horses.find((horse) => horse.horseId === horseId) ?? null;
  const slotsFull = Boolean(slots && slots.filled >= slots.max);
  const cartTotal = useMemo(() => {
    if (kind === "stallion_slot") return fees.stallionAnnualFee;
    return nominationFee(ageCategory, fees) + (autoPay ? fees.quarterlySustainingFee : 0);
  }, [kind, ageCategory, autoPay, fees]);

  const pickHorse = (id: string) => {
    setHorseId(id);
    const horse = catalog?.horses.find((item) => item.horseId === id);
    if (!horse) return;
    setDamName(horse.damName ?? "");
    setFoalYear(horse.foalYear ?? 2026);
    setAgeCategory(horse.ageCategory ?? "2yo");
    setRegistrationNumber(horse.registrationNumber ?? "");
    setPendingPapers(!horse.registrationNumber);
  };

  const goToSign = () => {
    setError("");
    setComplianceNote("");
    if (!participantState) {
      setComplianceNote("Choose the US state where you participate before checkout.");
      return;
    }
    if (!rulesAccepted) {
      setComplianceNote("Accept the official Stayblz Racing Challenge rules before checkout.");
      return;
    }
    if (isExcludedState(participantState, excludedStates)) {
      setError(stateExcludedMessage(participantState));
      return;
    }
    setStep(3);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    setComplianceNote("");
    if (!participantState) {
      setComplianceNote("Choose the US state where you participate before checkout.");
      setBusy(false);
      return;
    }
    if (!rulesAccepted) {
      setComplianceNote("Accept the official Stayblz Racing Challenge rules before checkout.");
      setBusy(false);
      return;
    }
    if (isExcludedState(participantState, excludedStates)) {
      setError(stateExcludedMessage(participantState));
      setBusy(false);
      return;
    }
    if (!signature) {
      setError("Sign the nomination agreement before submitting.");
      setBusy(false);
      return;
    }
    try {
      const compliance = complianceFields();
      const next =
        kind === "stallion_slot"
          ? await submitNomination({ kind, stallionName, equibaseSireId, ...compliance })
          : await submitNomination({
              kind: "offspring",
              horseId,
              sireSlotId,
              damName,
              foalYear,
              ageCategory,
              registrationNumber: pendingPapers ? undefined : registrationNumber || undefined,
              autoPaySustaining: autoPay,
              ...compliance,
            });
      if (isNominateWaitlist(next)) {
        setWaitlistNote(`Waitlisted. ${next.filled} / ${next.max} slots filled, ${next.waitlistCount} on the waitlist.`);
        return;
      }
      setResult(next);
      setStep(4);
    } catch (reason) {
      setError(nominationError(reason, "The nomination could not be submitted."));
    } finally {
      setBusy(false);
    }
  };

  const joinWaitlist = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await submitNomination({
        kind: "stallion_slot",
        stallionName: stallionName || "Waitlist stallion",
        equibaseSireId: equibaseSireId || "pending",
        ...(participantState && rulesAccepted ? complianceFields() : {}),
      });
      if (isNominateWaitlist(next)) {
        setWaitlistNote(`Waitlisted. ${next.waitlistCount} on the waitlist.`);
        return;
      }
      setResult(next);
      setStep(4);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The waitlist request could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  const handoff = () => {
    if (result?.checkoutUrl) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    setStep(4);
  };

  const signAgreement = async (draft: ChallengeSignatureDraft) => {
    setBusy(true);
    setError("");
    try {
      const saved = await submitChallengeSignature({
        documentType: kind === "stallion_slot" ? "stallion_enrollment" : "nomination_agreement",
        documentVersion: kind === "stallion_slot" ? STALLION_ENROLLMENT_VERSION : NOMINATION_AGREEMENT_VERSION,
        signerLegalName: draft.signerLegalName,
        method: draft.method,
        signaturePng: draft.signaturePng,
        typedName: draft.typedName,
        esignConsent: draft.esignConsent,
        esignConsentAt: new Date().toISOString(),
      });
      setSignature(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The nomination agreement could not be signed.");
    } finally {
      setBusy(false);
    }
  };

  const offspringReady = Boolean(selectedHorse?.eligibleToNominate && horseId && sireSlotId && damName);
  const excludedStates = config?.excludedStates ?? [];
  const rulesVersion = config?.activeRulesVersion || "2026-v1";
  const complianceReady = Boolean(participantState && rulesAccepted);

  const complianceFields = () => ({
    participantState,
    rulesVersion,
    rulesAcceptedAt: new Date().toISOString(),
  });

  const nominationError = (reason: unknown, fallback: string) => {
    if (challengeErrorCode(reason) === "state_excluded" || challengeErrorStatus(reason) === 403) {
      return stateExcludedMessage(participantState);
    }
    return reason instanceof Error ? reason.message : fallback;
  };

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Stayblz Racing Challenge</p>
        <h1>Nominate a horse</h1>
        <p className="sq-lede">Apply for a stallion slot or nominate offspring. Pending papers can still enter the cart.</p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <nav className="sq-subnav" aria-label="Challenge pages">
          <Link to="/challenge">Leaderboard</Link>
          <Link to="/challenge/nominate">Nominate</Link>
          <Link to="/challenge/payouts">Payout ledger</Link>
        </nav>
        {slots ? (
          <div className="sq-slot-card">
            <p className="sq-pool-label">Stallion slots</p>
            <p className="sq-slot-count">
              {slots.filled} / {slots.max} Slots Filled
            </p>
            <div className="sq-gap sq-slot-bar" aria-hidden="true">
              <span className="sq-gap-bar" style={{ width: `${stallionSlotFillPct(slots.filled, slots.max)}%` }} />
            </div>
            <p className="sq-pool-sub">
              {slots.open} open · {slots.waitlistCount} waitlisted
            </p>
            {slotsFull ? (
              <button type="button" className="sq-primary" onClick={() => void joinWaitlist()} disabled={busy}>
                Join the waitlist
              </button>
            ) : (
              <p className="sq-pool-sub">Slots remain open. A full book sends stallion applications to the waitlist.</p>
            )}
            {waitlistNote ? <p className="sq-pool-sub">{waitlistNote}</p> : null}
          </div>
        ) : null}
      </header>

      <ol className="sq-steps" aria-label="Nomination steps">
        {STEPS.map((label, index) => (
          <li key={label} className={index === step ? "is-on" : index < step ? "is-done" : ""}>
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      {error ? <p className="sq-error">{error}</p> : null}
      {queryNote ? <p className="sq-error">{queryNote}</p> : null}
      {preselectedName ? <p className="sq-mock-pill">Nominating {preselectedName}</p> : null}

      {nominatedHorse ? (
        <section className="sq-panel">
          <h2>{nominatedHorse.horseName} is already nominated</h2>
          <p>This horse is already in the current Stayblz Racing Challenge quarter.</p>
          <Link className="sq-primary" to="/challenge">
            See Challenge standing
          </Link>
        </section>
      ) : null}

      {!nominatedHorse && step === 0 ? (
        <section className="sq-panel">
          <h2>What are you nominating?</h2>
          <div className="sq-choice-row">
            <button type="button" className={`sq-choice${kind === "offspring" ? " is-on" : ""}`} onClick={() => setKind("offspring")}>
              Offspring nomination
            </button>
            <button type="button" className={`sq-choice${kind === "stallion_slot" ? " is-on" : ""}`} onClick={() => setKind("stallion_slot")}>
              Stallion slot · {money(fees.stallionAnnualFee)}
            </button>
          </div>
          <button type="button" className="sq-primary" onClick={() => setStep(1)}>
            Continue
          </button>
        </section>
      ) : null}

      {!nominatedHorse && step === 1 ? (
        <section className="sq-panel">
          <h2>{kind === "stallion_slot" ? "Stallion slot application" : "Offspring details"}</h2>
          {kind === "stallion_slot" ? (
            <>
              <label>
                Stallion name
                <input value={stallionName} onChange={(event) => setStallionName(event.target.value)} />
              </label>
              <label>
                Equibase sire id
                <input value={equibaseSireId} onChange={(event) => setEquibaseSireId(event.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label>
                Horse
                <select value={horseId} onChange={(event) => pickHorse(event.target.value)}>
                  {!horseId ? <option value="">Choose a horse</option> : null}
                  {(catalog?.horses ?? []).map((horse) => (
                    <option key={horse.horseId} value={horse.horseId} disabled={!horse.eligibleToNominate}>
                      {horse.horseName}
                      {horse.alreadyNominated ? " · already nominated" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sire slot
                <select value={sireSlotId} onChange={(event) => setSireSlotId(event.target.value)}>
                  {(catalog?.slots ?? []).map((slot) => (
                    <option key={slot.sireSlotId} value={slot.sireSlotId}>
                      {slot.stallionName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Dam
                <input value={damName} onChange={(event) => setDamName(event.target.value)} />
              </label>
              <label>
                Foal year
                <input type="number" value={foalYear} onChange={(event) => setFoalYear(Number(event.target.value))} />
              </label>
              <label>
                Age category
                <select value={ageCategory} onChange={(event) => setAgeCategory(event.target.value as AgeCategory)}>
                  <option value="weanling">Weanling · {money(fees.weanlingFee)}</option>
                  <option value="yearling">Yearling · {money(fees.yearlingFee)}</option>
                  <option value="2yo">2YO Entry · {money(fees.twoYoEntryFee)}</option>
                  <option value="3yo">3YO · {money(fees.twoYoEntryFee)}</option>
                  <option value="4yo_plus">4YO+ · {money(fees.twoYoEntryFee)}</option>
                </select>
              </label>
              <label className="sq-check">
                <input type="checkbox" checked={pendingPapers} onChange={(event) => setPendingPapers(event.target.checked)} />
                No papers yet — pending registration
              </label>
              {!pendingPapers ? (
                <label>
                  Registration number
                  <input value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} />
                </label>
              ) : null}
            </>
          )}
          <div className="sq-choice-row">
            <button type="button" className="sq-choice" onClick={() => setStep(0)}>
              Back
            </button>
            <button
              type="button"
              className="sq-primary"
              onClick={() => setStep(2)}
              disabled={kind === "stallion_slot" ? !stallionName || !equibaseSireId : !offspringReady}
            >
              Continue
            </button>
          </div>
        </section>
      ) : null}

      {!nominatedHorse && step === 2 ? (
        <section className="sq-panel">
          <h2>Nomination cart</h2>
          {kind === "stallion_slot" ? (
            <p>Stallion annual fee {money(fees.stallionAnnualFee)}</p>
          ) : (
            <>
              <p>
                {ageCategory === "weanling" ? "Weanling" : ageCategory === "yearling" ? "Yearling" : "2YO Entry"} {money(nominationFee(ageCategory, fees))}
              </p>
              <label className="sq-check">
                <input type="checkbox" checked={autoPay} onChange={(event) => setAutoPay(event.target.checked)} />
                Auto-pay Quarterly Sustaining {money(fees.quarterlySustainingFee)}
              </label>
            </>
          )}
          <p className="sq-cart-total">Due now {money(cartTotal)}</p>
          <label>
            Participant state
            <select
              value={participantState}
              onChange={(event) => {
                setParticipantState(event.target.value);
                setComplianceNote("");
                setError("");
              }}
            >
              <option value="">Choose a US state</option>
              {US_STATES.map((state) => (
                <option key={state.code} value={state.code}>
                  {state.name} ({state.code})
                  {isExcludedState(state.code, excludedStates) ? " · not offered" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="sq-check">
            <input type="checkbox" checked={rulesAccepted} onChange={(event) => setRulesAccepted(event.target.checked)} />
            I accept the official Stayblz Racing Challenge rules ({rulesVersion})
          </label>
          {complianceNote ? <p className="sq-error">{complianceNote}</p> : null}
          {participantState && isExcludedState(participantState, excludedStates) ? (
            <p className="sq-error">{stateExcludedMessage(participantState)}</p>
          ) : null}
          <div className="sq-choice-row">
            <button type="button" className="sq-choice" onClick={() => setStep(1)}>
              Back
            </button>
            <button
              type="button"
              className="sq-primary"
              onClick={goToSign}
              disabled={busy || !complianceReady || isExcludedState(participantState, excludedStates)}
            >
              Continue to e-sign
            </button>
          </div>
        </section>
      ) : null}

      {!nominatedHorse && step === 3 ? (
        <section className="sq-panel">
          <h2>{kind === "stallion_slot" ? "E-sign the stallion enrollment agreement" : "E-sign the nomination agreement"}</h2>
          <p>Sign the {kind === "stallion_slot" ? "stallion enrollment" : "nomination rules"} agreement before submitting.</p>
          <ChallengeSignaturePad
            documentLabel={kind === "stallion_slot" ? "stallion enrollment agreement" : "nomination rules agreement"}
            documentVersion={kind === "stallion_slot" ? STALLION_ENROLLMENT_VERSION : NOMINATION_AGREEMENT_VERSION}
            receipt={signature}
            busy={busy}
            onSign={signAgreement}
          />
          <div className="sq-choice-row">
            <button type="button" className="sq-choice" onClick={() => setStep(2)}>
              Back
            </button>
            <button type="button" className="sq-primary" disabled={busy || !signature} onClick={() => void submit()}>
              {busy ? "Submitting…" : "Submit nomination"}
            </button>
          </div>
        </section>
      ) : null}

      {!nominatedHorse && step === 4 ? (
        <section className="sq-panel">
          <h2>Checkout</h2>
          {result ? (
            <p>
              Status {result.status}. Payment intent {result.paymentIntentId}. Amount {money(result.amount)}.
            </p>
          ) : null}
          {result?.sustaining ? <p>Sustaining checkout is included. Amount {money(result.sustaining.amount)}.</p> : null}
          {signature ? (
            <p className="sq-pool-sub">
              Signed by {signature.signerLegalName} · {signature.documentVersion}
              {signature.documentHash ? ` · ${signature.documentHash}` : ""}
            </p>
          ) : null}
          <p>
            {result?.stub
              ? `Stub checkout. Payment intent ${result.paymentIntentId} is ready. Stripe test Checkout appears when the backend has test keys.`
              : result?.checkoutUrl
                ? "Continue to Stripe test Checkout."
                : "Checkout URL was empty."}
          </p>
          {result?.checkoutUrl ? (
            <button type="button" className="sq-primary" onClick={handoff}>
              Continue to checkout
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
