import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchChallengeConfig, fetchMySignatures, fetchNominationCatalog, fetchPricingQuote, fetchSlotScarcity, isAbortError, submitChallengeSignature, submitNomination } from "./api";
import { foundingStallionSlots, foundingWaveCopy, stallionsAreUncapped } from "./foundingSlots";
import { poolSplitCopy } from "./poolSplit";
import MaresBredCalculator from "./MaresBredCalculator";
import { PICKER_SEARCH_THRESHOLD, ageCategoryFromFoalYear, divisionLabelFromSex, fetchBarnHorses, filterBarnPicks, mergeBarnPicks, pickerFoaledLabel, type BarnPickHorse } from "./barnHorses";
import ChallengeBreedToggle from "./ChallengeBreedToggle";
import ChallengeSignaturePad from "./ChallengeSignaturePad";
import ChallengeSubnav from "./ChallengeSubnav";
import { PROGRAM_BREED_NAMES } from "./breed";
import { useChallengeBreed } from "./useChallengeBreed";
import { challengeErrorCode, challengeErrorStatus } from "./errors";
import { challengeUsesMock } from "./config";
import { money } from "./format";
import { MOCK_FEES, nominationFee } from "./mockStage3";
import { matchCatalogHorse, matchCatalogSlot, parseNominateQuery } from "./nominateQuery";
import { NOMINATION_AGREEMENT_VERSION, STALLION_ENROLLMENT_VERSION, type ChallengeSignatureDraft } from "./signatureUi";
import { DEFAULT_MARES_BRED, foundingFillPct, foundingSlotsClaimed, quoteStallionFee, waveFeesFromConfig, waveLabel } from "./wavePricing";
import type { PricingQuote } from "./types";
import { US_STATES, isExcludedState, stateExcludedMessage } from "./states";
import type { AgeCategory, ChallengeBreed, ChallengeConfig, ChallengeSignature, NominateCheckout, NominationCatalog, NominationCatalogHorse, SlotScarcity } from "./types";
import { isChallengeBreed, isNominateWaitlist } from "./types";
import "./challenge.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

const STEPS = ["Kind", "Details", "Cart", "E-sign", "Checkout"] as const;
const FEE_PROMPT = "Select a horse and age category to see fee breakdown";

function ageCategoryLabel(ageCategory: AgeCategory): string {
  if (ageCategory === "weanling") return "Weanling";
  if (ageCategory === "yearling") return "Yearling";
  return "2YO Entry";
}

export default function NominationPage() {
  const [params] = useSearchParams();
  const query = useMemo(() => parseNominateQuery(params), [params]);
  const [slots, setSlots] = useState<SlotScarcity | null>(null);
  const [config, setConfig] = useState<ChallengeConfig | null>(null);
  const [catalog, setCatalog] = useState<NominationCatalog | null>(null);
  const [barnHorses, setBarnHorses] = useState<BarnPickHorse[]>([]);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<"offspring" | "stallion_slot">("offspring");
  const [horseId, setHorseId] = useState("");
  const [horseName, setHorseName] = useState("");
  const [horseSex, setHorseSex] = useState("");
  const [lockedBreed, setLockedBreed] = useState<ChallengeBreed | null>(null);
  const { breed, setBreed, locked } = useChallengeBreed(lockedBreed);
  const [sireName, setSireName] = useState("");
  const [sireSlotId, setSireSlotId] = useState("");
  const [damName, setDamName] = useState("");
  const [foalYear, setFoalYear] = useState(2026);
  const [ageCategory, setAgeCategory] = useState<AgeCategory | "">("");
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
  const [manualMode, setManualMode] = useState(false);
  const [maresBred, setMaresBred] = useState(DEFAULT_MARES_BRED);
  const [pickQuery, setPickQuery] = useState("");
  const [quote, setQuote] = useState<PricingQuote | null>(null);

  const fees = config ?? MOCK_FEES;
  const picks = barnHorses;
  const visiblePicks = useMemo(
    () => (picks.length > PICKER_SEARCH_THRESHOLD ? filterBarnPicks(picks, pickQuery) : picks),
    [picks, pickQuery],
  );
  const noSiresEnrolled = Boolean((slots && slots.filled === 0) || (catalog && catalog.slots.length === 0));

  const applyPick = (horse: BarnPickHorse, nextCatalog: NominationCatalog | null) => {
    setManualMode(false);
    setHorseId(horse.horseId);
    setHorseName(horse.horseName);
    setHorseSex(horse.sex);
    setSireName(horse.sireName);
    setDamName(horse.damName);
    setFoalYear(horse.foalYear ?? 2026);
    setAgeCategory(horse.ageCategory ?? (horse.foalYear ? ageCategoryFromFoalYear(horse.foalYear) : ""));
    const catalogHorse = matchCatalogHorse(nextCatalog, horse.horseId, horse.horseName);
    setRegistrationNumber(catalogHorse?.registrationNumber ?? "");
    setPendingPapers(!catalogHorse?.registrationNumber);
    const slot = matchCatalogSlot(nextCatalog, null, horse.sireName);
    setSireSlotId(slot?.sireSlotId ?? "");
    if (slot) {
      setBreed(slot.breed);
      setLockedBreed(slot.breed);
    } else if (isChallengeBreed(horse.breed)) {
      setBreed(horse.breed);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchNominationCatalog(controller.signal),
      fetchMySignatures(controller.signal),
      fetchBarnHorses(controller.signal).catch(() => []),
    ])
      .then(([nextCatalog, nextSignatures, nextBarn]) => {
        const existing = nextSignatures.signatures.find((row) =>
          query.kind === "stallion_slot" ? row.documentType === "stallion_enrollment" : row.documentType === "nomination_agreement",
        );
        if (existing) setSignature(existing);
        if (controller.signal.aborted) return;
        setCatalog(nextCatalog);
        const nextPicks = mergeBarnPicks(nextBarn, nextCatalog);
        setBarnHorses(nextPicks);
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
            setBreed(slot.breed);
            setLockedBreed(slot.breed);
          } else if (query.stallionName) {
            setLockedBreed(breed);
          } else {
            setLockedBreed(null);
          }
          setStep(1);
          return;
        }

        const requested = query.horseId ? matchCatalogHorse(nextCatalog, query.horseId) : null;
        if (query.horseId && !requested) {
          const barnMatch = nextPicks.find((horse) => horse.horseId === query.horseId) ?? null;
          if (barnMatch) {
            applyPick(barnMatch, nextCatalog);
            setPreselectedName(barnMatch.horseName);
            setKind("offspring");
            setStep(1);
            return;
          }
          setHorseId("");
          setQueryNote("This horse is not in your current nomination list. Choose a horse below, or add it to My horses first.");
          const slot = matchCatalogSlot(nextCatalog, query.sireSlotId);
          if (slot) {
            setSireSlotId(slot.sireSlotId);
            setBreed(slot.breed);
            setLockedBreed(slot.breed);
          }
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

        if (requested) {
          const pick =
            nextPicks.find((item) => item.horseId === requested.horseId) ??
            mergeBarnPicks([], { ...nextCatalog, horses: [requested] })[0];
          if (pick) applyPick(pick, nextCatalog);
          setPreselectedName(requested.horseName);
          setKind("offspring");
          setStep(1);
        }
        const slot = matchCatalogSlot(nextCatalog, query.sireSlotId, requested?.sireName);
        if (slot) {
          setSireSlotId(slot.sireSlotId);
          setBreed(slot.breed);
          setLockedBreed(slot.breed);
        }
        if (query.kind === "offspring") {
          setKind("offspring");
          setStep(1);
        }
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nomination could not be opened.");
      });
    return () => controller.abort();
  }, [query.horseId, query.kind, query.sireSlotId, query.stallionName]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchSlotScarcity(controller.signal, breed), fetchChallengeConfig(controller.signal, breed)])
      .then(([nextSlots, nextConfig]) => {
        if (controller.signal.aborted) return;
        setSlots(nextSlots);
        setConfig(nextConfig);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nomination could not be opened.");
      });
    return () => controller.abort();
  }, [breed]);

  const selectedHorse = catalog?.horses.find((horse) => horse.horseId === horseId) ?? null;
  const selectedPick = picks.find((horse) => horse.horseId === horseId) ?? null;
  const filledSlots = slots?.filled ?? 0;
  const localQuote = useMemo(
    () => quoteStallionFee(filledSlots, maresBred, waveFeesFromConfig(config)),
    [filledSlots, maresBred, config],
  );
  const liveQuote = quote ?? {
    role: "stallion" as const,
    maresBred,
    ...localQuote,
    waveLabel: waveLabel(localQuote.wave),
  };
  const offspringFeeReady = Boolean((horseId || horseName.trim()) && ageCategory);
  const cartTotal = useMemo(() => {
    if (kind === "stallion_slot") return liveQuote.amount;
    if (!ageCategory || !(horseId || horseName.trim())) return 0;
    return nominationFee(ageCategory, fees) + (autoPay ? fees.quarterlySustainingFee : 0);
  }, [kind, ageCategory, autoPay, fees, liveQuote.amount, horseId, horseName]);

  useEffect(() => {
    if (kind !== "stallion_slot") return;
    const controller = new AbortController();
    fetchPricingQuote(maresBred, controller.signal, breed)
      .then((next) => {
        if (!controller.signal.aborted) setQuote(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setQuote(null);
      });
    return () => controller.abort();
  }, [kind, maresBred, filledSlots, breed]);

  const pickHorse = (id: string) => {
    const pick = picks.find((horse) => horse.horseId === id);
    if (pick) {
      applyPick(pick, catalog);
      return;
    }
    setHorseId(id);
    const horse = catalog?.horses.find((item) => item.horseId === id);
    if (!horse) return;
    setHorseName(horse.horseName);
    setHorseSex(horse.sex ?? "");
    setSireName(horse.sireName ?? "");
    setDamName(horse.damName ?? "");
    setFoalYear(horse.foalYear ?? 2026);
    setAgeCategory(horse.ageCategory ?? (horse.foalYear ? ageCategoryFromFoalYear(horse.foalYear) : ""));
    setRegistrationNumber(horse.registrationNumber ?? "");
    setPendingPapers(!horse.registrationNumber);
    const slot = matchCatalogSlot(catalog, null, horse.sireName);
    if (slot) {
      setSireSlotId(slot.sireSlotId);
      setBreed(slot.breed);
      setLockedBreed(slot.breed);
    }
  };

  const switchToStallion = () => {
    setKind("stallion_slot");
    setStep(1);
    setError("");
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
    if (kind === "offspring" && !ageCategory) {
      setError("Select a horse and age category before submitting.");
      setBusy(false);
      return;
    }
    try {
      const compliance = complianceFields();
      const next =
        kind === "stallion_slot"
          ? await submitNomination({
              kind,
              stallionName: stallionName.trim(),
              ...(equibaseSireId.trim() ? { equibaseSireId: equibaseSireId.trim() } : {}),
              breed,
              maresBred,
              ...compliance,
            })
          : await submitNomination({
              kind: "offspring",
              horseId,
              sireSlotId,
              damName,
              foalYear,
              ageCategory: ageCategory as AgeCategory,
              registrationNumber: pendingPapers ? undefined : registrationNumber || undefined,
              autoPaySustaining: autoPay,
              breed,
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

  const horseEligible = selectedHorse ? selectedHorse.eligibleToNominate : Boolean(horseId && horseName);
  const programSlots = (catalog?.slots ?? []).filter((slot) => slot.breed === breed);
  const offspringReady = Boolean(horseEligible && horseId && sireSlotId && damName && ageCategory && !noSiresEnrolled);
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
        <h1>{kind === "stallion_slot" ? "Enroll a stallion" : "Nominate a horse"}</h1>
        <p className="sq-lede">
          Pick a horse from My horses, or enroll a stallion. The program follows the stallion's breed, and offspring follow the
          sire. Pending papers can still enter the cart. {poolSplitCopy(config?.pursePoolSplit, config?.adminReserveSplit)}.
        </p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <ChallengeSubnav breed={breed} />
        <ChallengeBreedToggle
          breed={breed}
          onChange={(next) => {
            setBreed(next);
            setLockedBreed(null);
          }}
          locked={locked}
          lockNote={`This nomination stays in the ${PROGRAM_BREED_NAMES[breed]} program because the stallion is ${PROGRAM_BREED_NAMES[breed]}.`}
        />
      </header>

      <div className="sq-nominate-layout">
      <div className="sq-nominate-main">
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
            <button
              type="button"
              className={`sq-choice${kind === "offspring" ? " is-on" : ""}`}
              onClick={() => {
                setKind("offspring");
                setLockedBreed(sireSlotId ? lockedBreed : null);
              }}
            >
              Offspring nomination
            </button>
            <button
              type="button"
              className={`sq-choice${kind === "stallion_slot" ? " is-on" : ""}`}
              onClick={() => {
                setKind("stallion_slot");
                setLockedBreed(stallionName.trim() ? breed : null);
              }}
            >
              Stallion slot · {money(liveQuote.amount)}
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
          <label>
            Breed
            <select
              value={breed}
              onChange={(event) => {
                const next = event.target.value as ChallengeBreed;
                setBreed(next);
                if (kind === "offspring") setSireSlotId("");
              }}
              aria-label="Breed"
              disabled={locked}
            >
              <option value="QH">Quarter Horse (QH)</option>
              <option value="TB">Thoroughbred (TB)</option>
            </select>
          </label>
          {kind === "stallion_slot" ? (
            <>
              <label>
                Stallion name
                <input
                  value={stallionName}
                  onChange={(event) => {
                    const next = event.target.value;
                    setStallionName(next);
                    setLockedBreed(next.trim() ? breed : null);
                  }}
                />
              </label>
              <label>
                Equibase sire id (optional — we match automatically)
                <input value={equibaseSireId} onChange={(event) => setEquibaseSireId(event.target.value)} />
              </label>
              <MaresBredCalculator
                maresBred={maresBred}
                quote={liveQuote}
                filled={filledSlots}
                config={config}
                onChange={setMaresBred}
              />
            </>
          ) : (
            <>
              {noSiresEnrolled ? (
                <div className="sq-empty-sire" role="status">
                  <p>No stallions enrolled yet — enroll your stallion first or check back once stallion slots open.</p>
                  <button type="button" className="sq-primary" onClick={switchToStallion}>
                    Switch to Enroll a Stallion ({money(liveQuote.amount)})
                  </button>
                </div>
              ) : null}
              <div className="sq-horse-picks" aria-label="Pick from My Horses">
                <div className="sq-horse-picks-head">
                  <h3>Pick from My Horses</h3>
                  {picks.length ? (
                    <span className="sq-horse-picks-count">
                      {picks.length} {picks.length === 1 ? "horse" : "horses"}
                    </span>
                  ) : null}
                </div>
                {picks.length > PICKER_SEARCH_THRESHOLD ? (
                  <div className="sq-horse-pick-search">
                    <input
                      type="search"
                      value={pickQuery}
                      onChange={(event) => setPickQuery(event.target.value)}
                      placeholder="Search by name, sire, dam, or breed"
                      aria-label="Search your horses"
                      autoComplete="off"
                    />
                    {pickQuery.trim() ? (
                      <button type="button" className="sq-horse-pick-clear" onClick={() => setPickQuery("")}>
                        Clear
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {picks.length ? (
                  visiblePicks.length ? (
                    <>
                      {pickQuery.trim() ? (
                        <p className="sq-pool-sub sq-horse-pick-status" role="status">
                          Showing {visiblePicks.length} of {picks.length} horses
                        </p>
                      ) : null}
                      <div className={`sq-horse-pick-grid${picks.length > PICKER_SEARCH_THRESHOLD ? " is-scroll" : ""}`}>
                        {visiblePicks.map((horse) => {
                          const on = horse.horseId === horseId && !manualMode;
                          const foaled = pickerFoaledLabel(horse.foalYear);
                          const unavailable = horse.alreadyNominated
                            ? "Already nominated"
                            : !horse.eligibleToNominate
                              ? "Not eligible this quarter"
                              : "";
                          return (
                            <button
                              key={horse.horseId}
                              type="button"
                              className={`sq-horse-pick${on ? " is-on" : ""}`}
                              onClick={() => pickHorse(horse.horseId)}
                              disabled={horse.alreadyNominated || !horse.eligibleToNominate}
                              aria-pressed={on}
                            >
                              <span className="sq-horse-pick-top">
                                <strong>{horse.horseName}</strong>
                                {on ? <span className="sq-horse-pick-badge is-selected">Selected</span> : null}
                              </span>
                              <HorsePedigreeLine horse={horse} />
                              <span className="sq-horse-pick-meta">
                                {[foaled, horse.sex, divisionLabelFromSex(horse.sex, horse.ageCategory), horse.breed]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              {unavailable ? <span className="sq-horse-pick-badge is-muted">{unavailable}</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <p className="sq-pool-sub" role="status">
                      No horses match “{pickQuery.trim()}”. Try another name, or enter the details manually below.
                    </p>
                  )
                ) : (
                  <p className="sq-pool-sub">No horses are in My horses yet. Enter the details manually below.</p>
                )}
              </div>
              <button
                type="button"
                className="sq-choice"
                onClick={() => {
                  setManualMode(true);
                  setHorseId("");
                  setHorseName("");
                  setHorseSex("");
                  setSireName("");
                  setLockedBreed(null);
                  setAgeCategory("");
                }}
              >
                Or enter horse details manually
              </button>
              {manualMode ? (
                <>
                  <label>
                    Horse name
                    <input
                      value={horseName}
                      onChange={(event) => setHorseName(event.target.value)}
                    />
                  </label>
                  <label>
                    Horse ID
                    <input value={horseId} onChange={(event) => setHorseId(event.target.value)} />
                  </label>
                  <label>
                    Sex
                    <input
                      value={horseSex}
                      onChange={(event) => setHorseSex(event.target.value)}
                      placeholder="filly, colt, gelding…"
                    />
                  </label>
                </>
              ) : selectedPick || horseName ? (
                <p className="sq-pool-sub">
                  Selected {horseName || selectedPick?.horseName}
                  {horseSex ? ` · ${horseSex}` : ""}
                  {ageCategory ? ` · ${divisionLabelFromSex(horseSex, ageCategory)}` : ""}
                  {sireName ? ` · sire ${sireName}` : ""}
                </p>
              ) : null}
              <label>
                Sire slot
                <select
                  value={sireSlotId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSireSlotId(nextId);
                    const slot = (catalog?.slots ?? []).find((item) => item.sireSlotId === nextId || item.id === nextId);
                    if (slot) {
                      setBreed(slot.breed);
                      setLockedBreed(slot.breed);
                    } else {
                      setLockedBreed(null);
                    }
                  }}
                  disabled={noSiresEnrolled}
                >
                  {!sireSlotId ? <option value="">Choose a sire slot</option> : null}
                  {programSlots.map((slot) => (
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
                <input
                  type="number"
                  value={foalYear}
                  onChange={(event) => {
                    const year = Number(event.target.value);
                    setFoalYear(year);
                    setAgeCategory(ageCategoryFromFoalYear(year));
                  }}
                />
              </label>
              <label>
                Age category
                <select value={ageCategory} onChange={(event) => setAgeCategory(event.target.value as AgeCategory | "")}>
                  <option value="">Choose an age category</option>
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
            <button
              type="button"
              className="sq-choice"
              onClick={() => {
                setLockedBreed(null);
                setStep(0);
              }}
            >
              Back
            </button>
            <button
              type="button"
              className="sq-primary"
              onClick={() => setStep(2)}
              disabled={kind === "stallion_slot" ? !stallionName.trim() : !offspringReady}
            >
              Continue
            </button>
          </div>
        </section>
      ) : null}

      {!nominatedHorse && step === 2 ? (
        <section className="sq-panel">
          <h2>Nomination cart</h2>
          <p className="sq-pool-sub">Program {PROGRAM_BREED_NAMES[breed]} ({breed})</p>
          {kind === "stallion_slot" ? (
            <p>
              {liveQuote.waveLabel} stallion program slot {money(liveQuote.amount)}
            </p>
          ) : (
            <>
              <p>
                {horseName ? `${horseName} · ` : ""}
                {ageCategory ? `${ageCategoryLabel(ageCategory)} ${money(nominationFee(ageCategory, fees))}` : FEE_PROMPT}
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
      <aside className="sq-nominate-rail" aria-label="Nomination summary">
        {slots ? (
          <div className="sq-slot-card">
            <p className="sq-pool-label">Stallion slots</p>
            <p className="sq-slot-count">
              Founding {foundingStallionSlots(config, slots)} Wave ({foundingSlotsClaimed(slots.filled, foundingStallionSlots(config, slots))} / {foundingStallionSlots(config, slots)} Founding Slots Claimed)
            </p>
            <div className="sq-gap sq-slot-bar" aria-hidden="true">
              <span className="sq-gap-bar" style={{ width: `${foundingFillPct(slots.filled, foundingStallionSlots(config, slots))}%` }} />
            </div>
            <p className="sq-pool-sub">
              {foundingWaveCopy(
                foundingSlotsClaimed(slots.filled, foundingStallionSlots(config, slots)),
                foundingStallionSlots(config, slots),
                slots.filled,
                stallionsAreUncapped(config, slots),
              )}
            </p>
            <p className="sq-pool-sub">
              {liveQuote.earlyFoundingSlotsLeft} Early Founding slots left · enrollment stays open after {foundingStallionSlots(config, slots)}
            </p>
            <p className="sq-pool-sub">
              {waveLabel(liveQuote.wave)} entry {money(liveQuote.amount)} for this book size
            </p>
            {waitlistNote ? <p className="sq-pool-sub">{waitlistNote}</p> : null}
          </div>
        ) : null}
        <div className="sq-panel">
          <h2>Live fee summary</h2>
          <p className="sq-pool-sub">Program {PROGRAM_BREED_NAMES[breed]} ({breed})</p>
          <p>
            {kind === "stallion_slot"
              ? `${liveQuote.waveLabel} transferable stallion program slot ${money(liveQuote.amount)}`
              : offspringFeeReady && ageCategory
                ? `${ageCategoryLabel(ageCategory)} ${money(nominationFee(ageCategory, fees))}`
                : FEE_PROMPT}
          </p>
          {kind === "offspring" && offspringFeeReady ? (
            <p className="sq-pool-sub">
              Quarterly sustaining {money(fees.quarterlySustainingFee)}
              {autoPay ? " · auto-pay on" : " · auto-pay off"}
            </p>
          ) : null}
          {kind === "stallion_slot" || offspringFeeReady ? (
            <p className="sq-cart-total">Due now {money(cartTotal)}</p>
          ) : null}
          <p className="sq-pool-sub">Official rules {rulesVersion}</p>
          {participantState ? <p className="sq-pool-sub">Participant state {participantState}</p> : <p className="sq-pool-sub">Choose a US state before checkout.</p>}
          {horseName ? <p className="sq-pool-sub">Horse {horseName}</p> : null}
          {signature ? <p className="sq-pool-sub">Signed by {signature.signerLegalName}</p> : <p className="sq-pool-sub">Native Stayblz e-signature is required before checkout.</p>}
        </div>
      </aside>
      </div>
    </div>
  );
}
