import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, nominationsApi } from "../api";
import { dayLabel, moneyCents } from "../format";
import { useFeatures } from "../../features/flags";
import { loadPayBundle } from "./api";
import type { PayBundle, PayField, PayHorse } from "./contract";
import { startDigitalPay } from "./digitalPay";
import { buildCoverSheet, downloadPdf } from "./kitPdf";
import SignaturePad from "./SignaturePad";
import "../nominations.css";

type Step = "horse" | "review" | "sign" | "kit";

export default function PayFlow() {
  const { deadlineId = "" } = useParams();
  const [params] = useSearchParams();
  const flags = useFeatures();
  const [bundle, setBundle] = useState<PayBundle | null>(null);
  const [error, setError] = useState("");
  const [horse, setHorse] = useState<PayHorse | null>(null);
  const [fields, setFields] = useState<PayField[]>([]);
  const [step, setStep] = useState<Step>("review");
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);
  const [digitalNote, setDigitalNote] = useState("");

  useEffect(() => {
    let live = true;
    loadPayBundle(deadlineId)
      .then((next) => {
        if (!live) return;
        setBundle(next);
        setFields(next.fields);
        const requested = params.get("horse");
        const match = next.horses.find((item) => item.id === requested);
        if (match) {
          setHorse(match);
          setStep("review");
        } else if (next.horses.length === 1) {
          setHorse(next.horses[0]);
          setStep("review");
        } else {
          setStep("horse");
        }
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "This payment couldn't be opened.");
      });
    return () => {
      live = false;
    };
  }, [deadlineId, params]);

  const values = useMemo(() => fields.map((field) => ({ label: field.label, value: field.value })), [fields]);

  async function finishSign() {
    if (!bundle || !horse || !signature || busy) return;
    setBusy(true);
    setError("");
    try {
      const bytes = await buildCoverSheet(bundle, values, signature);
      downloadPdf(bytes, "preview-cup-mailing-kit.pdf");
      setSignature(null);
      setStep("kit");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The kit couldn't be built.");
    } finally {
      setBusy(false);
    }
  }

  async function markMailed() {
    if (!horse || busy) return;
    setBusy(true);
    try {
      await nominationsApi.markPaid(horse.id, deadlineId);
      setMailed(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That mark couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function shareCard() {
    const text = `Nominated! ${horse?.name ?? "Horse"} is pointed at ${bundle?.raceName ?? "the race"}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Nominated!", text });
        return;
      } catch {
        /* The member closed the share sheet. */
      }
    }
    await navigator.clipboard?.writeText(text);
  }

  if (error && !bundle) {
    return (
      <div className="nom nom-payflow">
        <p className="nom-error" role="alert">{error}</p>
        <Link className="nom-btn nom-btn-quiet" to="/nominations">Back to My schedule</Link>
      </div>
    );
  }
  if (!bundle) return <p className="nom-wait">Loading this payment…</p>;

  return (
    <div className="nom nom-payflow">
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Pay</h1>
        <p className="nom-lead">{bundle.raceName} · {bundle.deadlineLabel}</p>
      </header>
      <ol className="nom-steps" aria-label="Pay steps">
        {bundle.horses.length > 1 ? <li><span className="nom-chip" aria-current={step === "horse" ? "step" : undefined}>Horse</span></li> : null}
        <li><span className="nom-chip" aria-current={step === "review" ? "step" : undefined}>Review</span></li>
        <li><span className="nom-chip" aria-current={step === "sign" ? "step" : undefined}>Sign</span></li>
        <li><span className="nom-chip" aria-current={step === "kit" ? "step" : undefined}>Kit</span></li>
      </ol>

      {step === "horse" && (
        <section className="nom-card gx-glass" aria-labelledby="pay-horse">
          <h2 id="pay-horse">Which horse?</h2>
          <div className="nom-chips">
            {bundle.horses.map((item) => (
              <button key={item.id} type="button" className="nom-chip" onClick={() => { setHorse(item); setStep("review"); }}>
                {item.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === "review" && (
        <section className="nom-card gx-glass" aria-labelledby="pay-review">
          <h2 id="pay-review">{bundle.prefill ? "Looks right" : "Type the details"}</h2>
          {!bundle.prefill && (
            <p className="nom-lead">We couldn't fill the form from the profile. Use the official form and type the details here.</p>
          )}
          {bundle.formUrl ? (
            <a className="nom-btn nom-btn-quiet" href={bundle.formUrl} target="_blank" rel="noreferrer">Official form</a>
          ) : null}
          <FormPreview title={bundle.formTitle} fields={fields} pageCount={bundle.pageCount} />
          <div className="nom-form-fields">
            {fields.map((field) => (
              <label key={field.id} className="nom-field">
                <span>{field.label}</span>
                <input
                  value={field.value}
                  onChange={(event) => setFields((current) => current.map((item) => item.id === field.id ? { ...item, value: event.target.value } : item))}
                />
              </label>
            ))}
          </div>
          <button type="button" className="nom-btn" onClick={() => setStep("sign")}>Looks right</button>
          {flags.nominationChecks && (
            <button
              type="button"
              className="nom-btn nom-btn-quiet"
              onClick={() => setDigitalNote(startDigitalPay().status === "coming_soon" ? "Pay digitally — coming soon" : "")}
            >
              Pay digitally — coming soon
            </button>
          )}
          {digitalNote ? <p className="nom-meta">{digitalNote}</p> : null}
        </section>
      )}

      {step === "sign" && (
        <section className="nom-card gx-glass" aria-labelledby="pay-sign">
          <h2 id="pay-sign">Sign</h2>
          <p className="nom-lead">Draw a new signature for this form. It is not saved for next time.</p>
          <SignaturePad onChange={setSignature} />
          <button type="button" className="nom-btn" disabled={!signature || busy} onClick={() => void finishSign()}>
            {busy ? "Building…" : "Use this signature"}
          </button>
        </section>
      )}

      {step === "kit" && (
        <section className="nom-card gx-glass" aria-labelledby="pay-kit">
          <h2 id="pay-kit">Get my kit</h2>
          <p className="nom-lead">The cover sheet downloaded. Print it with the form.</p>
          <dl className="nom-kit">
            <div><dt>Payee</dt><dd>{bundle.payeeName}</dd></div>
            <div><dt>Payable to</dt><dd>{bundle.payableTo}</dd></div>
            <div><dt>Mail to</dt><dd>{bundle.address.join(", ")}</dd></div>
            <div><dt>Deadline</dt><dd>{dayLabel(bundle.dueOn)}</dd></div>
            <div><dt>Amount</dt><dd>{moneyCents(bundle.amountCents)}</dd></div>
          </dl>
          {bundle.certifiedMail ? <p className="nom-state">Send this by certified mail.</p> : null}
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => window.print()}>Print</button>
          <article className="nom-nominated gx-glass" aria-labelledby="pay-done">
            <p className="nom-kicker">Nominated!</p>
            <h2 id="pay-done">{horse?.name}</h2>
            <p>{bundle.raceName}</p>
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void shareCard()}>Share</button>
            <button type="button" className="nom-btn" onClick={() => void markMailed()} disabled={busy || mailed}>
              {mailed ? "Marked as mailed" : "Mark as mailed"}
            </button>
          </article>
        </section>
      )}
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
    </div>
  );
}

function FormPreview({ title, fields, pageCount }: { title: string; fields: PayField[]; pageCount: number }) {
  const pageFields = fields.filter((field) => field.page === 1);
  return (
    <div className="nom-form-preview">
      <p className="nom-meta">{title} · Page 1 of {pageCount}</p>
      <div className="nom-form-page" aria-hidden="true">
        {pageFields.map((field) => (
          <span key={field.id} className="nom-form-spot" style={{ left: `${field.x * 100}%`, top: `${field.y * 100}%`, width: `${field.w * 100}%` }}>
            {field.value || field.label}
          </span>
        ))}
      </div>
    </div>
  );
}
