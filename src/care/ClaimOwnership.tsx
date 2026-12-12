import { useState, type FormEvent } from "react";
import { errorText } from "../components/community/api";
import {
  CLAIM_LABEL,
  care,
  claimStatusFromHorse,
  lockedBreed,
  type CareBreed,
  type ClaimEvidence,
  type ClaimStatus,
} from "./api";

const BREEDS: { value: CareBreed; label: string }[] = [
  { value: "quarter_horse", label: "Quarter Horse" },
  { value: "thoroughbred", label: "Thoroughbred" },
];

const badgeClass = (status: ClaimStatus) =>
  status === "verified" ? "care-badge" : status === "rejected" ? "care-badge is-bad" : status === "held" ? "care-badge is-held" : status === "claimed_pending" ? "care-badge is-pending" : "care-badge is-muted";

/** My horses → horse → Claim ownership. A horse is owned only when the badge says Verified owner. */
export default function ClaimOwnership({
  horseId,
  horseName,
  breed,
  owned,
}: {
  horseId: string;
  horseName: string;
  breed: string;
  owned?: boolean;
}) {
  const fixed = owned ? lockedBreed(breed) ?? "thoroughbred" : lockedBreed(breed);
  const [choice, setChoice] = useState<CareBreed>(fixed ?? "quarter_horse");
  const [registry, setRegistry] = useState("");
  const [number, setNumber] = useState("");
  const [evidence, setEvidence] = useState<ClaimEvidence>("registration");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<ClaimStatus>(claimStatusFromHorse(owned));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const locked = !!fixed;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "verified" || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const fields = { breed: choice, registry: registry.trim(), registrationNumber: number.trim() };
      const result =
        evidence === "transfer"
          ? await care.claim(horseId, { evidence, ...fields })
          : file
            ? await care.claimFile(horseId, { evidence, ...fields }, file, file.type || "application/octet-stream")
            : null;
      if (!result) {
        setError("Choose the document to upload.");
        return;
      }
      setStatus(result.claim.status);
      setNote(
        result.claim.status === "held"
          ? "Another claim matches this horse. Neither person is shown as the owner until Stayblz reviews it."
          : evidence === "transfer"
            ? "The previous owner can confirm this transfer. Stayblz still reviews it before the horse is verified."
            : "Stayblz will review this claim. The horse is not shown as owned yet.",
      );
    } catch (e) {
      setError(errorText(e, "The claim couldn't be sent."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="care-card gx-glass" onSubmit={(e) => void submit(e)}>
      <div>
        <p className="care-kicker">{horseName}</p>
        <h2>Claim ownership</h2>
      </div>
      <p className={badgeClass(status)} role="status">{CLAIM_LABEL[status]}</p>
      <p className="care-note">A horse is shown as owned only after Stayblz verifies the claim.</p>
      <fieldset className="care-choices" disabled={status === "verified"}>
        <legend className="care-kicker">Breed{locked ? " · locked" : ""}</legend>
        {BREEDS.map((item) => (
          <label key={item.value} className={`care-choice${choice === item.value ? " is-on" : ""}`}>
            <input
              type="radio"
              name="breed"
              checked={choice === item.value}
              disabled={locked && item.value !== fixed}
              onChange={() => setChoice(item.value)}
            />
            <span><strong>{item.label}</strong></span>
          </label>
        ))}
      </fieldset>
      <div className="care-row two">
        <label className="cm-field">
          <span>Registry</span>
          <input value={registry} maxLength={40} onChange={(e) => setRegistry(e.target.value)} disabled={status === "verified"} />
        </label>
        <label className="cm-field">
          <span>Registration number</span>
          <input value={number} maxLength={40} onChange={(e) => setNumber(e.target.value)} disabled={status === "verified"} />
        </label>
      </div>
      <fieldset className="care-choices" disabled={status === "verified"}>
        <legend className="care-kicker">Evidence</legend>
        {(
          [
            ["registration", "Registration certificate"],
            ["bill_of_sale", "Bill of sale"],
            ["transfer", "Ask the previous owner to confirm"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={`care-choice${evidence === value ? " is-on" : ""}`}>
            <input type="radio" name="evidence" checked={evidence === value} onChange={() => setEvidence(value)} />
            <span><strong>{label}</strong></span>
          </label>
        ))}
      </fieldset>
      {evidence !== "transfer" && status !== "verified" && (
        <label className="cm-field">
          <span>Document</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      )}
      {error && <p className="cm-error" role="alert">{error}</p>}
      {note && <p className="care-note" role="status">{note}</p>}
      {status !== "verified" && (
        <button type="submit" className="cm-btn cm-btn-primary" disabled={busy}>
          {busy ? "Sending…" : "Submit claim"}
        </button>
      )}
    </form>
  );
}
