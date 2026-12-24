import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchNominationCatalog, isAbortError, joinWaitlist, submitNomination } from "./api";
import { challengeUsesMock } from "./config";
import { money } from "./format";
import { nominationFee } from "./mockStage3";
import type { AgeCategory, NominateResponse, NominationCatalog } from "./types";
import "./challenge.css";

const STEPS = ["Kind", "Details", "Cart", "E-sign", "Checkout"] as const;

export default function NominationPage() {
  const [params] = useSearchParams();
  const checkoutId = params.get("checkout");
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
  const [signed, setSigned] = useState(false);
  const [result, setResult] = useState<NominateResponse | null>(null);
  const [waitlistNote, setWaitlistNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchNominationCatalog(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setCatalog(next);
        if (next.horses[0]) {
          setHorseId(next.horses[0].horseId);
          setDamName(next.horses[0].damName);
          setFoalYear(next.horses[0].foalYear);
          setAgeCategory(next.horses[0].ageCategory);
        }
        if (next.slots[0]) setSireSlotId(next.slots[0].sireSlotId);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nomination could not be opened.");
      });
    return () => controller.abort();
  }, []);

  const slotsFull = Boolean(catalog && catalog.activeStallionSlots >= catalog.maxStallionSlots);
  const fees = catalog?.fees;
  const cartTotal = useMemo(() => {
    if (!fees) return 0;
    if (kind === "stallion_slot") return fees.stallionAnnualFee;
    return nominationFee(ageCategory, fees) + (autoPay ? fees.quarterlySustainingFee : 0);
  }, [fees, kind, ageCategory, autoPay]);

  const pickHorse = (id: string) => {
    setHorseId(id);
    const horse = catalog?.horses.find((item) => item.horseId === id);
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
      setResult(next);
      setStep(3);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The nomination could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  const handoff = () => {
    const url = result?.checkoutUrl;
    if (url) {
      window.location.assign(url);
      return;
    }
    setStep(4);
  };

  if (checkoutId) {
    return (
      <div className="sq-page">
        <header className="sq-hero">
          <p className="sq-kicker">Supreme Q Racing Challenge</p>
          <h1>Checkout handoff</h1>
          <p className="sq-lede">Mock checkout for nomination {checkoutId}. Live mode redirects to the URL the backend returns.</p>
          <Link className="sq-text-link" to="/challenge">
            Back to leaderboard
          </Link>
        </header>
      </div>
    );
  }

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
        {catalog ? (
          <div className="sq-slot-card">
            <p className="sq-pool-label">Stallion slots</p>
            <p className="sq-slot-count">
              {catalog.activeStallionSlots} / {catalog.maxStallionSlots} Slots Filled
            </p>
            {slotsFull ? (
              <button
                type="button"
                className="sq-primary"
                onClick={() => {
                  void joinWaitlist({ stallionName: stallionName || "Waitlist stallion", equibaseSireId: equibaseSireId || "pending" }).then(
                    (row) => setWaitlistNote(`Waitlisted at position ${row.position}.`),
                  );
                }}
              >
                Join the waitlist
              </button>
            ) : (
              <p className="sq-pool-sub">Slots remain open. A full book shows the waitlist call to action.</p>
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
              Stallion slot · {money(fees?.stallionAnnualFee ?? 5000)}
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
              <label>
                Horse
                <select value={horseId} onChange={(event) => pickHorse(event.target.value)}>
                  {(catalog?.horses ?? []).map((horse) => (
                    <option key={horse.horseId} value={horse.horseId}>
                      {horse.horseName}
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
                  <option value="weanling">Weanling · {money(fees?.weanlingFee ?? 700)}</option>
                  <option value="yearling">Yearling · {money(fees?.yearlingFee ?? 700)}</option>
                  <option value="2yo">2YO Entry · {money(fees?.twoYoEntryFee ?? 1000)}</option>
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
            <p>Stallion annual fee {money(fees?.stallionAnnualFee ?? 5000)}</p>
          ) : (
            <>
              <p>
                {ageCategory === "weanling" ? "Weanling" : ageCategory === "yearling" ? "Yearling" : "2YO Entry"}{" "}
                {money(nominationFee(ageCategory, fees))}
              </p>
              <label className="sq-check">
                <input type="checkbox" checked={autoPay} onChange={(event) => setAutoPay(event.target.checked)} />
                Auto-pay Quarterly Sustaining {money(fees?.quarterlySustainingFee ?? 500)}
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
          <p>The backend did not return a checkout URL. Payment intent {result?.paymentIntentId ?? "—"} is ready for Stripe Checkout.</p>
        </section>
      ) : null}
    </div>
  );
}
