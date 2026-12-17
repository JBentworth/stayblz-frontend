import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { nominationsApi } from "../api";
import { moneyCents } from "../format";
import { paymentApi, statusLabel } from "../payments/api";
import { createCheckPayment, digitalPrice, horsesForPay, loadKit, officialDocumentId, postKit } from "./api";
import { FACT_LABELS, type CheckPayment, type PayKit } from "./contract";
import { buildCoverSheet, downloadPdf } from "./kitPdf";
import SignaturePad from "./SignaturePad";
import "../nominations.css";

type Step = "horse" | "review" | "sign" | "kit";
const STEPS: Step[] = ["horse", "review", "sign", "kit"];

type Choice = { id: string; name: string };

export default function PayFlow() {
  const { raceId = "" } = useParams();
  const [search] = useSearchParams();
  const flags = useFeatures();
  const deadlineId = search.get("deadlineId") ?? search.get("deadline") ?? "";
  const documentId = search.get("documentId") ?? "";
  const requestedHorse = search.get("horseId") ?? search.get("horse") ?? "";
  const [choices, setChoices] = useState<Choice[]>([]);
  const [horsesState, setHorsesState] = useState<"loading" | "ready" | "error">(requestedHorse ? "ready" : "loading");
  const [horseError, setHorseError] = useState("");
  const [horseQuery, setHorseQuery] = useState("");
  const [horseAttempt, setHorseAttempt] = useState(0);
  const [horseId, setHorseId] = useState(requestedHorse);
  const [step, setStep] = useState<Step>(requestedHorse ? "review" : "horse");
  const [kit, setKit] = useState<PayKit | null>(null);
  const [facts, setFacts] = useState<Record<string, string>>({});
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);
  const [digital, setDigital] = useState("");
  const [quote, setQuote] = useState<CheckPayment | null>(null);
  const [filledFormId, setFilledFormId] = useState<string | null>(null);
  const [paidNote, setPaidNote] = useState("");

  useEffect(() => {
    if (requestedHorse) return;
    let gone = false;
    setHorsesState("loading");
    setHorseError("");
    horsesForPay(raceId, deadlineId).then((list) => {
      if (gone) return;
      setChoices(list);
      setHorsesState("ready");
      const named = list.find((horse) => horse.id === requestedHorse);
      if (named) setHorseId(named.id);
      if (list.length === 1) {
        setHorseId(list[0].id);
        setStep("review");
      }
    }).catch((reason) => {
      if (gone) return;
      setChoices([]);
      setHorsesState("error");
      setHorseError(reason instanceof ApiError ? reason.message : "The horses couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, horseAttempt, raceId, requestedHorse]);

  useEffect(() => {
    if (!flags.nominationManualPayments || !horseId || !deadlineId) {
      setPaidNote("");
      return;
    }
    let gone = false;
    paymentApi.timeline(horseId).then((body) => {
      if (gone) return;
      const item = body.stakes.flatMap((stake) => stake.installments).find((row) => row.id === deadlineId);
      setPaidNote(item && item.status !== "due" && item.status !== "missed" ? statusLabel(item.status) : "");
    }).catch(() => {
      if (!gone) setPaidNote("");
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, flags.nominationManualPayments, horseId]);

  useEffect(() => {
    if (!raceId || !horseId || !deadlineId) return;
    let gone = false;
    setError("");
    setKit(null);
    const open = documentId
      ? Promise.resolve(documentId)
      : officialDocumentId(raceId);
    open.then((formId) => {
      if (gone) return null;
      if (!formId) throw new ApiError(404, "That official form isn't ready yet.", "not_found");
      return loadKit(raceId, horseId, formId, deadlineId);
    }).then((next) => {
      if (gone || !next) return;
      setKit(next);
      setFacts(next.facts);
    }).catch((reason) => {
      if (!gone) setError(reason instanceof ApiError ? reason.message : "The form couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, documentId, horseId, raceId]);

  const index = STEPS.indexOf(step);
  const needle = horseQuery.trim().toLowerCase();
  const shown = needle ? choices.filter((horse) => horse.name.toLowerCase().includes(needle)) : choices;
  const prefilled = kit ? kit.strategy !== "sheet" : true;
  const price = digitalPrice(quote, moneyCents);

  async function finishSign() {
    if (!kit || !signature || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await postKit(kit.raceId, {
        horseId: kit.horseId,
        documentId: kit.documentId,
        deadlineId: kit.deadlineId,
        signaturePng: signature,
      });
      setFilledFormId(saved.filledFormId);
      if (saved.cover) setKit({ ...kit, cover: saved.cover });
      if (saved.pdfBase64) downloadPdf(saved.pdfBase64, "nomination-kit.pdf");
      else downloadPdf(await buildCoverSheet(kit, facts, signature), "nomination-kit.pdf");
      setSignature(null);
      setStep("kit");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The kit couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function digitalPay() {
    setDigital("Pay digitally — coming soon");
    if (!filledFormId) return;
    try {
      const payment = await createCheckPayment(filledFormId);
      setQuote(payment);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The payment record couldn't be opened.");
    }
  }

  async function markMailed() {
    if (!kit || busy) return;
    setBusy(true);
    try {
      await nominationsApi.markPaid(kit.horseId, kit.deadlineId);
      setMailed(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That status couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  function share() {
    const text = `${facts.horseName || "Horse"} is nominated for ${kit?.cover.deadlineLabel || "the race"}.`;
    if (navigator.share) void navigator.share({ title: "Nominated!", text });
    else void navigator.clipboard?.writeText(text);
  }

  return (
    <section className="nom nom-payflow">
      <ol className="nom-steps" aria-label="Pay steps">
        {STEPS.map((name, place) => {
          const done = place < index;
          const current = place === index;
          const label = `${name[0].toUpperCase()}${name.slice(1)}`;
          return (
            <li key={name} className={current ? "is-current" : done ? "is-done" : undefined} aria-current={current ? "step" : undefined}>
              <span className="nom-step-mark" aria-hidden="true">{done ? "✓" : place + 1}</span>
              <span className="nom-step-name">{label}{done ? <span className="nom-sr"> completed</span> : null}</span>
            </li>
          );
        })}
      </ol>
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Pay</h1>
      </header>
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
      {step !== "horse" && !kit ? <p className="nom-wait">Loading this payment…</p> : null}

      {step === "horse" ? (
        <div className="nom-horse-step">
          <h2>Which horse?</h2>
          {horsesState === "loading" ? (
            <div className="nom-horse-skeleton" aria-busy="true" aria-live="polite">
              <p className="nom-meta">Loading your horses…</p>
              <span />
              <span />
              <span />
            </div>
          ) : null}
          {horsesState === "error" ? (
            <div className="nom-empty gx-glass">
              <p role="alert">{horseError || "The horses couldn't load."}</p>
              <button type="button" className="nom-btn" onClick={() => setHorseAttempt((n) => n + 1)}>Retry</button>
            </div>
          ) : null}
          {horsesState === "ready" && choices.length === 0 ? (
            <div className="nom-empty gx-glass">
              <h3>No horses on this account</h3>
              <p>Add a horse, then come back to pay a nomination.</p>
              <div className="nom-choice">
                <Link className="nom-btn" to="/account/horses?edit=new">Add a horse</Link>
                <Link className="nom-btn nom-btn-quiet" to="/account/horses">My horses</Link>
              </div>
            </div>
          ) : null}
          {horsesState === "ready" && choices.length > 0 ? (
            <>
              {choices.length > 6 ? (
                <label className="nom-field nom-horse-search">
                  <span>Search horses</span>
                  <input
                    type="search"
                    value={horseQuery}
                    placeholder="Search by name"
                    onChange={(event) => setHorseQuery(event.target.value)}
                  />
                </label>
              ) : null}
              <div className="nom-choice">
                {shown.map((horse) => (
                  <button
                    key={horse.id}
                    type="button"
                    className={horse.id === horseId ? "nom-horse-card is-selected" : "nom-horse-card"}
                    aria-pressed={horse.id === horseId}
                    onClick={() => { setHorseId(horse.id); setStep("review"); }}
                  >
                    {horse.name}
                  </button>
                ))}
              </div>
              {shown.length === 0 ? <p className="nom-meta">No horse matches that search.</p> : null}
            </>
          ) : null}
        </div>
      ) : null}

      {step === "review" && kit ? (
        <div>
          <h2>Looks right</h2>
          <p className="nom-meta">{kit.documentTitle}</p>
          {prefilled ? <FormPreview facts={facts} /> : (
            <p className="nom-state">The form couldn't be filled in. Use the official form and the typed details below.</p>
          )}
          <div className="nom-form">
            {Object.entries(facts).map(([key, value]) => (
              <label key={key} className="nom-field"><span>{FACT_LABELS[key] ?? key}</span>
                <input value={value} onChange={(event) => setFacts({ ...facts, [key]: event.target.value })} />
              </label>
            ))}
          </div>
          {paidNote ? <p className="nom-state is-paid">{paidNote}</p> : (
            <div className="nom-choice">
              <button type="button" className="nom-btn" onClick={() => setStep("sign")}>Looks right</button>
              {flags.nominationChecks ? (
                <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
              ) : null}
            </div>
          )}
          {digital ? <p className="nom-meta">{digital}{price ? ` · ${price}` : ""}</p> : null}
        </div>
      ) : null}

      {step === "sign" ? (
        <div>
          <h2>Sign</h2>
          <p className="nom-meta">Draw it here. It is used for this kit only and is not saved.</p>
          <SignaturePad onChange={setSignature} />
          <button type="button" className="nom-btn" disabled={!signature || busy} onClick={() => void finishSign()}>Use this signature</button>
        </div>
      ) : null}

      {step === "kit" && kit ? (
        <div>
          <h2>Get my kit</h2>
          <dl className="nom-kit">
            <div><dt>Payable to</dt><dd>{kit.cover.payableTo || "The association"}</dd></div>
            <div><dt>Mail to</dt><dd>{kit.cover.addressLines.join(", ") || "The address on the form"}</dd></div>
            <div><dt>Deadline</dt><dd>{kit.cover.deadlineLabel || "Payment"}{kit.cover.dueOn ? ` · ${kit.cover.dueOn}` : ""}</dd></div>
            <div><dt>Amount</dt><dd>{kit.cover.amountCents == null ? "See the form" : moneyCents(kit.cover.amountCents)}</dd></div>
          </dl>
          {kit.cover.certifiedMail ? <p className="nom-meta">Send this by certified mail.</p> : null}
          {digital && price ? <p className="nom-meta">{digital} · {price}</p> : null}
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => window.print()}>Print</button>
            {flags.nominationChecks && !paidNote ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          <div className="nom-nominated gx-glass">
            <p className="nom-kicker">Nominated!</p>
            <h2>{facts.horseName || "Horse"}</h2>
            <p>{kit.cover.deadlineLabel || kit.documentTitle}</p>
            <div className="nom-choice">
              <button type="button" className="nom-btn" onClick={share}>Share</button>
              <button type="button" className="nom-btn nom-btn-quiet" disabled={mailed || busy} onClick={() => void markMailed()}>
                {mailed ? "Marked as mailed" : "Mark as mailed"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function FormPreview({ facts }: { facts: Record<string, string> }) {
  const rows = Object.entries(facts).slice(0, 6);
  return (
    <div className="nom-form-page" aria-hidden="true">
      {rows.map(([key, value], index) => (
        <span key={key} className="nom-form-spot" style={{ left: "8%", top: `${18 + index * 12}%` }}>{value}</span>
      ))}
    </div>
  );
}
