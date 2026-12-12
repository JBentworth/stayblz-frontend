import { useState } from "react";
import Modal from "../components/Modal";
import { errorText, type Horse } from "../components/community/api";
import { OWNERSHIP_DISCLAIMER } from "../care/api";
import { api, apiUpload } from "../api";
import "../care/care.css";

export type CertificateResult = {
  breedConfirmed: boolean;
  needsReview: boolean;
  ownerMismatch?: boolean;
  confidence?: number;
  evidenceId?: string;
  disclaimer?: string;
};

export function needsBreedConfirm(horse: Pick<Horse, "breedConfirmed" | "breedConfirmationNeeded" | "breedConfirmStatus">): boolean {
  if (horse.breedConfirmed || horse.breedConfirmStatus === "confirmed") return false;
  return horse.breedConfirmationNeeded === true || horse.breedConfirmStatus === "in_review" || horse.breedConfirmStatus === "no_match";
}

/** A quiet prompt on a horse whose breed was typed in, not matched by a registry. */
export default function BreedConfirm({
  horse,
  onConfirmed,
}: {
  horse: Horse;
  onConfirmed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(horse.breedConfirmStatus ?? null);
  const [reason, setReason] = useState(horse.breedConfirmReason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [address, setAddress] = useState("");
  if (!needsBreedConfirm(horse) && status !== "in_review" && status !== "no_match") return null;
  if (status === "confirmed") return null;

  const label = status === "in_review" ? "In review" : status === "no_match" ? "Didn't match" : "Breed not yet confirmed by registry";

  async function openSheet() {
    setOpen(true);
    if (address) return;
    try {
      const inbox = await api.get<{ address: string }>(`/api/my-horses/${horse.id}/registry-inbox`);
      setAddress(inbox.address ?? "");
    } catch {
      setAddress("");
    }
  }

  async function upload(file: File | null) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiUpload<CertificateResult>(
        `/api/my-horses/${horse.id}/certificate`,
        file,
        { "Content-Type": file.type || "application/octet-stream" },
      );
      if (result.breedConfirmed) {
        setStatus("confirmed");
        setReason(result.ownerMismatch ? "The name on the certificate does not match the Stayblz owner, so ownership is unchanged." : "");
        onConfirmed?.();
      } else if (result.needsReview) {
        setStatus("in_review");
      } else {
        setStatus("no_match");
        setReason("The certificate did not match this horse.");
      }
    } catch (e) {
      setError(errorText(e, "The certificate couldn't be sent."));
    } finally {
      setBusy(false);
    }
  }

  async function copyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button type="button" className="breed-note" onClick={() => void openSheet()}>
        {label}
        {status === "no_match" && reason ? ` · ${reason}` : ""}
      </button>
      {open && (
        <Modal label={`Confirm ${horse.name}'s breed`} className="modal-sm" onClose={() => setOpen(false)}>
          <h2>Confirm the breed</h2>
          <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
          {status === "in_review" && <p className="care-badge is-pending" role="status">In review</p>}
          {status === "no_match" && (
            <p className="care-badge is-bad" role="status">Didn't match{reason ? ` · ${reason}` : ""}</p>
          )}
          <label className="cm-field">
            <span>Upload certificate</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              aria-label="Upload certificate"
              disabled={busy}
              onChange={(e) => void upload(e.target.files?.[0] ?? null)}
            />
            <small>Camera or a PDF or photo. Stayblz does not send it to the registry.</small>
          </label>
          <div className="reg-where">
            <p className="care-kicker">Forward the confirmation email</p>
            <p className="care-note">Forward the registry's confirmation to this address from your own mail.</p>
            {address ? (
              <>
                <code>{address}</code>
                <button type="button" className="cm-btn" onClick={() => void copyAddress()}>{copied ? "Copied" : "Copy"}</button>
              </>
            ) : (
              <p className="care-note">Loading the forwarding address…</p>
            )}
          </div>
          {error && <p className="cm-error" role="alert">{error}</p>}
          {busy && <p role="status">Sending…</p>}
          <button type="button" className="cm-btn" onClick={() => setOpen(false)}>Close</button>
        </Modal>
      )}
    </>
  );
}
