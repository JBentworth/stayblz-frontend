import { useEffect, useMemo, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { fetchMyVerifications, isAbortError, submitOwnershipVerification } from "./api";
import { ownershipPill } from "./ownershipUi";
import type {
  NominationCatalog,
  OwnershipRole,
  OwnershipVerification,
  PayoutLedger,
  ProofDocumentType,
} from "./types";
import {
  OWNERSHIP_ROLE_LABELS,
  OWNERSHIP_ROLES,
  PROOF_DOCUMENT_LABELS,
  ROLE_PROOF_DOCUMENTS,
} from "./types";

type HorseOption = { horseId: string; horseName: string };

export default function OwnershipVerifyPanel({
  open,
  ledger,
  catalog,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  ledger: PayoutLedger | null;
  catalog: NominationCatalog | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const horses = useMemo<HorseOption[]>(() => {
    const seen = new Map<string, string>();
    for (const horse of ledger?.horses ?? []) seen.set(horse.horseId, horse.horseName);
    for (const horse of catalog?.horses ?? []) {
      if (!seen.has(horse.horseId)) seen.set(horse.horseId, horse.horseName);
    }
    return [...seen.entries()].map(([horseId, horseName]) => ({ horseId, horseName }));
  }, [ledger, catalog]);

  const [mine, setMine] = useState<OwnershipVerification[]>([]);
  const [role, setRole] = useState<OwnershipRole>("owner");
  const [horseId, setHorseId] = useState("");
  const [stallionSlotId, setStallionSlotId] = useState("");
  const [proofDocumentType, setProofDocumentType] = useState<ProofDocumentType>("aqha_registration");
  const [documentReference, setDocumentReference] = useState("");
  const [legalEntityName, setLegalEntityName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");

  const proofs = ROLE_PROOF_DOCUMENTS[role];
  const needsStallion = role === "stallion_owner" || role === "stallion_farm";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetchMyVerifications(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setMine(next.verifications);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Your verification submissions could not be loaded.");
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (!horses.some((horse) => horse.horseId === horseId)) setHorseId(horses[0]?.horseId ?? "");
  }, [horses, horseId]);

  useEffect(() => {
    const slots = catalog?.slots ?? [];
    if (!slots.some((slot) => slot.sireSlotId === stallionSlotId)) setStallionSlotId(slots[0]?.sireSlotId ?? "");
  }, [catalog, stallionSlotId]);

  useEffect(() => {
    if (!proofs.includes(proofDocumentType)) setProofDocumentType(proofs[0]);
  }, [proofs, proofDocumentType]);

  if (!open) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await submitOwnershipVerification({
        role,
        horseId: horseId || undefined,
        stallionSlotId: needsStallion ? stallionSlotId || undefined : undefined,
        proofDocumentType,
        documentReference,
        legalEntityName: legalEntityName.trim() || undefined,
      });
      const next = await fetchMyVerifications();
      setMine(next.verifications);
      setDocumentReference("");
      setSaved("Verification submitted. Related-party awards stay held until an admin reviews this packet.");
      onSubmitted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The verification could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal label="Verify ownership or role" className="sq-drawer-modal gx-layer" onClose={onClose}>
      <div className="sq-drawer sq-verify-drawer">
        <DialogHead
          kicker="Stayblz Racing Challenge"
          title="Verify ownership / role"
          onClose={onClose}
          closeLabel="Close verification"
        />
        <p className="sq-lede">
          Related-party awards stay held until Stayblz verifies the claimant. Submit the legal entity, role, proof document, and a document link or registration reference.
        </p>
        {error ? <p className="sq-error">{error}</p> : null}
        {saved ? <p className="sq-live-status">{saved}</p> : null}

        <form
          className="sq-panel sq-verify-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label>
            Role
            <select value={role} onChange={(event) => setRole(event.target.value as OwnershipRole)}>
              {OWNERSHIP_ROLES.map((item) => (
                <option key={item} value={item}>
                  {OWNERSHIP_ROLE_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Horse
            <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
              {!horseId ? <option value="">Choose a horse</option> : null}
              {horses.map((horse) => (
                <option key={horse.horseId} value={horse.horseId}>
                  {horse.horseName}
                </option>
              ))}
            </select>
          </label>
          {needsStallion ? (
            <label>
              Stallion slot
              <select value={stallionSlotId} onChange={(event) => setStallionSlotId(event.target.value)}>
                {(catalog?.slots ?? []).map((slot) => (
                  <option key={slot.sireSlotId} value={slot.sireSlotId}>
                    {slot.stallionName}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            Legal entity name
            <input value={legalEntityName} onChange={(event) => setLegalEntityName(event.target.value)} autoComplete="organization" />
          </label>
          <label>
            Proof document
            <select value={proofDocumentType} onChange={(event) => setProofDocumentType(event.target.value as ProofDocumentType)}>
              {proofs.map((item) => (
                <option key={item} value={item}>
                  {PROOF_DOCUMENT_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Document link or reference
            <input
              value={documentReference}
              onChange={(event) => setDocumentReference(event.target.value)}
              placeholder="Registration number or document URL"
            />
          </label>
          <button type="submit" className="sq-primary" disabled={busy || !documentReference.trim() || (!horseId && !needsStallion) || (needsStallion && !stallionSlotId && !horseId)}>
            {busy ? "Submitting…" : "Submit verification"}
          </button>
        </form>

        <section className="sq-verify-mine" aria-label="Your verification submissions">
          <h2>Your submissions</h2>
          {mine.length === 0 ? <p className="sq-pool-sub">No ownership or role packets submitted yet.</p> : null}
          <ul className="sq-verify-list">
            {mine.map((row) => {
              const pill = ownershipPill(row.verificationStatus);
              return (
                <li key={row.id} className="sq-verify-card">
                  <div className="sq-pill-row">
                    <strong>{OWNERSHIP_ROLE_LABELS[row.role]}</strong>
                    <span className={`sq-pill sq-pill-${pill.tone}`}>{pill.text}</span>
                  </div>
                  <p className="sq-pool-sub">
                    {row.legalEntityName || "Legal entity not named"} · {PROOF_DOCUMENT_LABELS[row.proofDocumentType]} · {row.documentReference}
                  </p>
                  {row.reviewNotes ? <p className="sq-pool-sub">Review notes: {row.reviewNotes}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
