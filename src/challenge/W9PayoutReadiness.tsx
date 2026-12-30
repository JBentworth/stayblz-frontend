import { useEffect, useMemo, useState } from "react";
import { fetchMySignatures, fetchMyW9, isAbortError, submitChallengeSignature, submitChallengeW9 } from "./api";
import ChallengeSignaturePad from "./ChallengeSignaturePad";
import { ownershipPill } from "./ownershipUi";
import { W9_CERTIFICATION_VERSION, type ChallengeSignatureDraft } from "./signatureUi";
import type { ChallengeSignature, ChallengeW9, PayoutLedger } from "./types";
import { US_STATES } from "./states";
import {
  W9_ADDRESS_MAX,
  W9_BUSINESS_NAME_MAX,
  W9_CITY_MAX,
  W9_LEGAL_NAME_MAX,
  W9_LLC_TAX_CLASSES,
  W9_LLC_TAX_CLASS_LABELS,
  W9_LLC_TAX_CLASS_LETTERS,
  W9_TAX_CLASSIFICATIONS,
  W9_TAX_CLASSIFICATION_LABELS,
  maskTinLast4,
  tinLast4FromInput,
  w9FormErrors,
  w9OnFile,
  w9Pill,
  w9SignatureIsFresh,
  type W9LlcTaxClass,
  type W9TaxClassification,
  type W9TinType,
} from "./w9Ui";

function checklistTone(done: boolean, pending = false): "ok" | "warn" {
  return done && !pending ? "ok" : "warn";
}

export default function W9PayoutReadiness({
  ledger,
  onChanged,
}: {
  ledger: PayoutLedger | null;
  onChanged: () => void;
}) {
  const [w9, setW9] = useState<ChallengeW9 | null>(null);
  const [signature, setSignature] = useState<ChallengeSignature | null>(null);
  const [error, setError] = useState("");
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [legalName, setLegalName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [taxClassification, setTaxClassification] = useState<W9TaxClassification | "">("");
  const [llcTaxClass, setLlcTaxClass] = useState<W9LlcTaxClass | "">("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [tinType, setTinType] = useState<W9TinType | "">("");
  const [tinLast4, setTinLast4] = useState("");

  const draft = {
    legalName,
    businessName,
    taxClassification,
    llcTaxClass,
    addressLine1,
    city,
    state,
    postalCode,
    tinType,
    tinLast4,
  };

  const load = (signal?: AbortSignal) => {
    Promise.all([fetchMyW9(signal), fetchMySignatures(signal)])
      .then(([nextW9, nextSignatures]) => {
        if (signal?.aborted) return;
        setW9(nextW9);
        const nextSignature = nextSignatures.signatures.find((row) => row.documentType === "w9_certification") ?? null;
        if (nextW9?.status === "rejected") {
          const fresh =
            nextSignature &&
            w9SignatureIsFresh({
              signatureId: nextSignature.id,
              signedAt: nextSignature.signedAt,
              rejectedSignatureId: nextW9.signatureId,
              rejectedAt: nextW9.reviewedAt || nextW9.submittedAt,
            });
          setSignature(fresh ? nextSignature : null);
          return;
        }
        setSignature(nextSignature);
      })
      .catch((reason) => {
        if (isAbortError(reason, signal)) return;
        setError(reason instanceof Error ? reason.message : "Payout readiness could not be loaded.");
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [ledger]);

  const owner = useMemo(() => {
    const rows = (ledger?.horses ?? []).flatMap((horse) => horse.stakeholders.filter((item) => item.role === "owner"));
    return rows[0] ?? null;
  }, [ledger]);

  const ownershipVerified = owner?.ownershipStatus === "verified";
  const w9Ready = w9OnFile(w9?.status ?? owner?.w9Status);
  const stripeReady = owner?.connectStatus === "ready";
  const ownership = owner ? ownershipPill(owner.ownershipStatus) : { text: "Held · verification", tone: "warn" as const };
  const w9Status = w9Pill(w9?.status ?? owner?.w9Status);
  const showForm = !w9 || w9.status === "rejected" || w9.status === "not_started";

  const collectFormErrors = () => {
    const next = w9FormErrors(draft);
    setFormErrors(next);
    return next;
  };

  const sign = async (draftSignature: ChallengeSignatureDraft) => {
    const nextErrors = collectFormErrors();
    if (nextErrors.length) {
      setError("");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await submitChallengeSignature({
        documentType: "w9_certification",
        documentVersion: W9_CERTIFICATION_VERSION,
        signerLegalName: draftSignature.signerLegalName,
        method: draftSignature.method,
        signaturePng: draftSignature.signaturePng,
        typedName: draftSignature.typedName,
        esignConsent: draftSignature.esignConsent,
        esignConsentAt: new Date().toISOString(),
      });
      setSignature(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The W-9 certification could not be signed.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const nextErrors = collectFormErrors();
    if (nextErrors.length) {
      setError("");
      return;
    }
    if (!signature || (w9?.status === "rejected" && !w9SignatureIsFresh({
      signatureId: signature.id,
      signedAt: signature.signedAt,
      rejectedSignatureId: w9.signatureId,
      rejectedAt: w9.reviewedAt || w9.submittedAt,
    }))) {
      setError("Sign the W-9 certification before submitting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await submitChallengeW9({
        legalName: legalName.trim(),
        businessName: businessName.trim() || undefined,
        taxClassification: taxClassification as W9TaxClassification,
        llcTaxClass: taxClassification === "llc" ? (llcTaxClass as W9LlcTaxClass) : undefined,
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: state.trim().toUpperCase(),
        postalCode: postalCode.trim(),
        tinType: tinType as W9TinType,
        tinLast4: tinLast4.trim(),
        signatureId: signature.id,
      });
      setW9(saved);
      setFormErrors([]);
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The W-9 could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <ol className="sq-ready-bar sq-span-all" aria-label="Payout Readiness">
      <li>
        <span>Ownership verified</span>
        <span className={`sq-pill sq-pill-${ownership.tone}`}>{ownershipVerified ? "Verified" : ownership.text}</span>
      </li>
      <li>
        <span>W-9 on file</span>
        <span className={`sq-pill sq-pill-${w9Status.tone}`}>{w9Ready ? "W-9 on file" : w9Status.text}</span>
      </li>
      <li>
        <span>Challenge payout onboarding</span>
        <span className={`sq-pill sq-pill-${checklistTone(stripeReady)}`}>{stripeReady ? "Ready" : "Setup pending"}</span>
      </li>
    </ol>
    <section className="sq-panel sq-w9-panel" aria-label="Payout Readiness and W-9 Tax Form">
      <h2>Payout Readiness & W-9 Tax Form</h2>
      <p className="sq-pool-sub">
        Related parties — owners, breeders, stallion owners and farms, trainers, and jockeys — complete ownership verification, a W-9, and Challenge payout onboarding before awards can leave hold. Challenge Stripe stays in test mode, so this setup is separate from Barn Office Connect.
      </p>
      {error ? <p className="sq-error">{error}</p> : null}
      {formErrors.length ? (
        <ul className="sq-error sq-w9-errors" aria-live="polite">
          {formErrors.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {w9 && w9.status !== "rejected" ? (
        <div className="sq-sign-receipt">
          <p>
            W-9 for <strong>{w9.legalName}</strong> is {w9.status.replace(/_/g, " ")}.
          </p>
          <p className="sq-pool-sub">
            {w9.tinType.toUpperCase()} last 4 {w9.tinLast4} · {w9.city}, {w9.state}
          </p>
          {w9.status === "pending_review" ? <p className="sq-pool-sub">Awards stay held while the W-9 is in review.</p> : null}
        </div>
      ) : null}
      {w9?.status === "rejected" ? (
        <p className="sq-pool-sub">This W-9 was rejected. Complete the form and sign a new certification before submitting again.</p>
      ) : null}
      {showForm ? (
        <form
          className="sq-w9-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label>
            Legal name
            <input
              value={legalName}
              onChange={(event) => setLegalName(event.target.value)}
              autoComplete="name"
              maxLength={W9_LEGAL_NAME_MAX}
            />
          </label>
          <label>
            Business name (optional)
            <input
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              maxLength={W9_BUSINESS_NAME_MAX}
            />
          </label>
          <label>
            Tax classification
            <select value={taxClassification} onChange={(event) => setTaxClassification(event.target.value as W9TaxClassification | "")}>
              <option value="">Choose a classification</option>
              {W9_TAX_CLASSIFICATIONS.map((value) => (
                <option key={value} value={value}>
                  {W9_TAX_CLASSIFICATION_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          {taxClassification === "llc" ? (
            <label>
              LLC tax class
              <select value={llcTaxClass} onChange={(event) => setLlcTaxClass(event.target.value as W9LlcTaxClass | "")}>
                <option value="">Choose C, S, or P</option>
                {W9_LLC_TAX_CLASSES.map((value) => (
                  <option key={value} value={value}>
                    {W9_LLC_TAX_CLASS_LETTERS[value]} · {W9_LLC_TAX_CLASS_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            Address line 1
            <input
              value={addressLine1}
              onChange={(event) => setAddressLine1(event.target.value)}
              autoComplete="address-line1"
              maxLength={W9_ADDRESS_MAX}
            />
          </label>
          <label>
            City
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              autoComplete="address-level2"
              maxLength={W9_CITY_MAX}
            />
          </label>
          <label>
            State
            <select value={state} onChange={(event) => setState(event.target.value)}>
              <option value="">Choose a state</option>
              {US_STATES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
          <label>
            ZIP code
            <input value={postalCode} onChange={(event) => setPostalCode(event.target.value)} autoComplete="postal-code" inputMode="numeric" />
          </label>
          <label>
            TIN type
            <select value={tinType} onChange={(event) => setTinType(event.target.value as W9TinType | "")}>
              <option value="">Choose SSN or EIN</option>
              <option value="ssn">SSN</option>
              <option value="ein">EIN</option>
            </select>
          </label>
          <label>
            Last 4 digits of SSN or EIN
            <input
              value={tinLast4.length === 4 ? maskTinLast4(tinLast4, tinType) : tinLast4}
              onChange={(event) => setTinLast4(tinLast4FromInput(event.target.value))}
              onPaste={(event) => {
                event.preventDefault();
                setTinLast4(tinLast4FromInput(event.clipboardData.getData("text")));
              }}
              inputMode="numeric"
              autoComplete="off"
            />
          </label>
          <p className="sq-pool-sub">Stayblz stores only the last 4 TIN digits on this form. Full SSN or EIN numbers are never requested here.</p>
          <ChallengeSignaturePad
            documentLabel="W-9 certification"
            documentVersion={W9_CERTIFICATION_VERSION}
            receipt={signature}
            busy={busy}
            onSign={sign}
          />
          <button type="submit" className="sq-primary" disabled={busy}>
            {busy ? "Submitting W-9…" : "Submit W-9"}
          </button>
        </form>
      ) : null}
    </section>
    </>
  );
}
