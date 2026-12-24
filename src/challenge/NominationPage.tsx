import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchSlotScarcity, isAbortError, submitNomination } from "./api";
import { challengeUsesMock } from "./config";
import { money } from "./format";
import { MOCK_FEES, mockNominationCatalog, nominationFee } from "./mockStage3";
import type { AgeCategory, NominateCheckout, SlotScarcity } from "./types";
import { isNominateWaitlist } from "./types";
import "./challenge.css";

const STEPS = ["Kind", "Details", "Cart", "E-sign", "Checkout"] as const;

export default function NominationPage() {
  const mockCatalog = challengeUsesMock() ? mockNominationCatalog() : null;
  const [slots, setSlots] = useState<SlotScarcity | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<"offspring" | "stallion_slot">("offspring");
  const [horseId, setHorseId] = useState(mockCatalog?.horses[0]?.horseId ?? "");
  const [sireSlotId, setSireSlotId] = useState(mockCatalog?.slots[0]?.sireSlotId ?? "");
  const [damName, setDamName] = useState(mockCatalog?.horses[0]?.damName ?? "");
  const [foalYear, setFoalYear] = useState(mockCatalog?.horses[0]?.foalYear ?? 2026);
  const [ageCategory, setAgeCategory] = useState<AgeCategory>(mockCatalog?.horses[0]?.ageCategory ?? "weanling");
  const [pendingPapers, setPendingPapers] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [stallionName, setStallionName] = useState("");
  const [equibaseSireId, setEquibaseSireId] = useState("");
  const [autoPay, setAutoPay] = useState(true);
  const [signed, setSigned] = useState(false);
  const [result, setResult] = useState<NominateCheckout | null>(null);
  const [waitlistNote, setWaitlistNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSlotScarcity(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setSlots(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nomination could not be opened.");
      });
    return () => controller.abort();
  }, []);

  const slotsFull = Boolean(slots && slots.filled >= slots.max);
  const cartTotal = useMemo(() => {
    if (kind === "stallion_slot") return MOCK_FEES.stallionAnnualFee;
    return nominationFee(ageCategory) + (autoPay ? MOCK_FEES.quarterlySustainingFee : 0);
  }, [kind, ageCategory, autoPay]);

  const pickHorse = (id: string) => {
    setHorseId(id);
    const horse = mockCatalog?.horses.find((item) => item.horseId === id);
    if (!horse) return;
    setDamName(horse.damName);
    setFoalYear(horse.foalYear);
    setAgeCategory(horse.ageCategory);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const next =
        kind === "stallion_slot"
          ? await submitNomination({ kind, stallionName, equibaseSireId })
          : await submitNomination({
              kind: "offspring",
              horseId,
              sireSlotId,
              damName,
              foalYear,
              ageCategory,
              registrationNumber: pendingPapers ? undefined : registrationNumber || undefined,
              autoPaySustaining: autoPay,
            });
      if (isNominateWaitlist(next)) {
        setWaitlistNote(`Waitlisted. ${next.filled} / ${next.max} slots filled, ${next.waitlistCount} on the waitlist.`);
        return;
      }
      setResult(next);
      setStep(3);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The nomination could not be submitted.");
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
      });
      if (isNominateWaitlist(next)) {
        setWaitlistNote(`Waitlisted. ${next.waitlistCount} on the waitlist.`);
        return;
      }
      setResult(next);
      setStep(3);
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

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Supreme Q Racing Challenge</p>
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

      {step === 0 ? (
        <section className="sq-panel">
          <h2>What are you nominating?</h2>
          <div className="sq-choice-row">
            <button type="button" className={`sq-choice${kind === "offspring" ? " is-on" : ""}`} onClick={() => setKind("offspring")}>
              Offspring nomination
            </button>
            <button type="button" className={`sq-choice${kind === "stallion_slot" ? " is-on" : ""}`} onClick={() => setKind("stallion_slot")}>
              Stallion slot · {money(MOCK_FEES.stallionAnnualFee)}
            </button>
          </div>
          <button type="button" className="sq-primary" onClick={() => setStep(1)}>
            Continue
          </button>
        </section>
      ) : null}

      {step === 1 ? (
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
              {mockCatalog ? (
                <>
                  <p className="sq-pool-sub">Mock-only horse and sire lists. The live API has no nomination catalog.</p>
                  <label>
                    Horse
                    <select value={horseId} onChange={(event) => pickHorse(event.target.value)}>
                      {mockCatalog.horses.map((horse) => (
                        <option key={horse.horseId} value={horse.horseId}>
                          {horse.horseName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Sire slot
                    <select value={sireSlotId} onChange={(event) => setSireSlotId(event.target.value)}>
                      {mockCatalog.slots.map((slot) => (
                        <option key={slot.sireSlotId} value={slot.sireSlotId}>
                          {slot.stallionName}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <p className="sq-pool-sub">The live API has no nomination catalog. Enter the horse id and sire slot id.</p>
                  <label>
                    Horse id
                    <input value={horseId} onChange={(event) => setHorseId(event.target.value)} />
                  </label>
                  <label>
                    Sire slot id
                    <input value={sireSlotId} onChange={(event) => setSireSlotId(event.target.value)} />
                  </label>
                </>
              )}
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
                  <option value="weanling">Weanling · {money(MOCK_FEES.weanlingFee)}</option>
                  <option value="yearling">Yearling · {money(MOCK_FEES.yearlingFee)}</option>
                  <option value="2yo">2YO Entry · {money(MOCK_FEES.twoYoEntryFee)}</option>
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
              disabled={kind === "stallion_slot" ? !stallionName || !equibaseSireId : !horseId || !sireSlotId || !damName}
            >
              Continue
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="sq-panel">
          <h2>Nomination cart</h2>
          {kind === "stallion_slot" ? (
            <p>Stallion annual fee {money(MOCK_FEES.stallionAnnualFee)}</p>
          ) : (
            <>
              <p>
                {ageCategory === "weanling" ? "Weanling" : ageCategory === "yearling" ? "Yearling" : "2YO Entry"} {money(nominationFee(ageCategory))}
              </p>
              <label className="sq-check">
                <input type="checkbox" checked={autoPay} onChange={(event) => setAutoPay(event.target.checked)} />
                Auto-pay Quarterly Sustaining {money(MOCK_FEES.quarterlySustainingFee)}
              </label>
            </>
          )}
          <p className="sq-cart-total">Due now {money(cartTotal)}</p>
          <div className="sq-choice-row">
            <button type="button" className="sq-choice" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="sq-primary" onClick={() => void submit()} disabled={busy}>
              {busy ? "Submitting…" : "Submit nomination"}
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 && result ? (
        <section className="sq-panel">
          <h2>E-sign the nomination agreement</h2>
          <p>
            Status {result.status}. Payment intent {result.paymentIntentId}. Amount {money(result.amount)}.
          </p>
          {result.sustaining ? <p>Sustaining checkout is included. Amount {money(result.sustaining.amount)}.</p> : null}
          {result.eSignUrl ? (
            <p>
              Agreement link:{" "}
              <a href={result.eSignUrl} target="_blank" rel="noreferrer">
                Open e-sign stub
              </a>
            </p>
          ) : null}
          <label className="sq-check">
            <input type="checkbox" checked={signed} onChange={(event) => setSigned(event.target.checked)} />
            I signed the Supreme Q nomination agreement
          </label>
          <button type="button" className="sq-primary" disabled={!signed} onClick={handoff}>
            Continue to checkout
          </button>
        </section>
      ) : null}

      {step === 4 ? (
        <section className="sq-panel">
          <h2>Checkout</h2>
          <p>
            {result?.stub
              ? `Stub checkout. Payment intent ${result.paymentIntentId} is ready. Stripe test Checkout appears when the backend has test keys.`
              : "Checkout URL was empty."}
          </p>
        </section>
      ) : null}
    </div>
  );
}
