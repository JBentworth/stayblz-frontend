import { useState, type FormEvent } from "react";
import { errorText } from "../components/community/api";
import {
  CLAIM_LABEL,
  OWNERSHIP_DISCLAIMER,
  badgeClass,
  care,
  lockedBreed,
  registryForBreed,
  type CareBreed,
  type ClaimStatus,
} from "./api";

const BREEDS: { value: CareBreed; label: string }[] = [
  { value: "quarter_horse", label: "Quarter Horse" },
  { value: "thoroughbred", label: "Thoroughbred" },
];

type EvidenceChoice = "registration" | "filed_transfer" | "self";

/** My horses → horse → Claim ownership. A self-claim stays pending. Registry papers come from a filing. */
export default function ClaimOwnership({
  horseId,
  horseName,
  breed,
  status: initial,
}: {
  horseId: string;
  horseName: string;
  breed: string;
  status: ClaimStatus;
}) {
  const fixed = initial === "registry_documented" ? lockedBreed(breed) ?? "thoroughbred" : lockedBreed(breed);
  const [choice, setChoice] = useState<CareBreed>(fixed ?? "quarter_horse");
  const [number, setNumber] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [evidence, setEvidence] = useState<EvidenceChoice>("registration");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<ClaimStatus>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const locked = !!fixed;
  const registry = registryForBreed(choice);
  const done = status === "registry_documented";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (done || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (evidence === "self") {
        const result = await care.claimNote(horseId, { evidence: "transfer", breed: choice });
        setStatus(result.claim.status);
        setNote(
          result.claim.status === "held"
            ? "Another claim matches this horse. Neither person has registry papers on file until one filing is matched."
            : "A self-claim stays pending until a Jockey Club or AQHA filing matches. It does not put registry papers on file.",
        );
        return;
      }
      if (!file) {
        setError("Choose the document to upload.");
        return;
      }
      const filing = evidence === "registration" ? "registration" : choice === "thoroughbred" ? "jc_transfer" : "aqha_transfer";
      const result = await care.claimFile(
        horseId,
        { evidence: filing, breed: choice, registry, registrationNumber: number.trim(), documentName: documentName.trim() },
        file,
        file.type || "application/octet-stream",
      );
      setStatus(result.claim.status);
      setNote(
        result.claim.status === "held"
          ? "Another claim matches this horse. Neither person has registry papers on file until one filing is matched."
          : "The filing is in. It stays pending until it matches a Jockey Club or AQHA record.",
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
      <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
      <p className="care-note">Upload a registry certificate or a filed transfer. A self-claim alone stays pending.</p>
      {!fixed && <p className="care-note">Set the breed to Quarter Horse or Thoroughbred. The two registries are never mixed.</p>}
      <fieldset className="care-choices" disabled={done}>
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
            <span>
              <strong>{item.label}</strong>
              <small>{item.value === "thoroughbred" ? "The Jockey Club" : "AQHA"}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="care-note" role="status">Registry: {registry === "JC" ? "JC · The Jockey Club" : "AQHA"}</p>
      <fieldset className="care-choices" disabled={done}>
        <legend className="care-kicker">Evidence</legend>
        {(
          [
            ["registration", "Registration certificate"],
            ["filed_transfer", choice === "thoroughbred" ? "Filed Jockey Club transfer" : "Filed AQHA transfer"],
            ["self", "Self-claim only"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={`care-choice${evidence === value ? " is-on" : ""}`}>
            <input type="radio" name="evidence" checked={evidence === value} onChange={() => setEvidence(value)} />
            <span>
              <strong>{label}</strong>
              {value === "self" && <small>Stays pending. A note on Stayblz is not a registry filing.</small>}
            </span>
          </label>
        ))}
      </fieldset>
      {evidence !== "self" && !done && (
        <>
          <div className="care-row two">
            <label className="cm-field">
              <span>Name on the document</span>
              <input value={documentName} maxLength={120} required onChange={(e) => setDocumentName(e.target.value)} />
            </label>
            <label className="cm-field">
              <span>Registration number</span>
              <input value={number} maxLength={40} required onChange={(e) => setNumber(e.target.value)} />
            </label>
          </div>
          <label className="cm-field">
            <span>Document</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </>
      )}
      {error && <p className="cm-error" role="alert">{error}</p>}
      {note && <p className="care-note" role="status">{note}</p>}
      {!done && (
        <button type="submit" className="cm-btn cm-btn-primary" disabled={busy}>
          {busy ? "Sending…" : evidence === "self" ? "Submit self-claim" : "Submit claim"}
        </button>
      )}
    </form>
  );
}
