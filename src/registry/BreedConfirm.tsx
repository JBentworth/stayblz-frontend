import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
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
  horse: Pick<Horse, "id" | "breedConfirmed" | "breedConfirmationNeeded" | "breedConfirmStatus" | "breedConfirmReason"> & { name?: string };
  onConfirmed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(horse.breedConfirmStatus ?? null);
  const [reason, setReason] = useState(horse.breedConfirmReason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [address, setAddress] = useState("");
  const [fileName, setFileName] = useState("");

  useEffect(() => {
    if (horse.breedConfirmStatus) setStatus(horse.breedConfirmStatus);
    if (horse.breedConfirmReason) setReason(horse.breedConfirmReason);
  }, [horse.breedConfirmStatus, horse.breedConfirmReason]);

  if (!needsBreedConfirm(horse) && status !== "in_review" && status !== "no_match") return null;
  if (status === "confirmed" || horse.breedConfirmed) return null;

  const label = status === "in_review" ? "In review" : status === "no_match" ? "Didn't match" : "Breed not yet confirmed by registry";
  const horseName = horse.name ?? "this horse";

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
    setFileName(file.name);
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
    <div className="breed-confirm">
      <button type="button" className="breed-note" onClick={() => void openSheet()}>
        {label}
        {status === "no_match" && reason ? ` · ${reason}` : ""}
      </button>
      {label === "Breed not yet confirmed by registry" && (
        <button type="button" className="breed-nudge" onClick={() => void openSheet()}>
          Confirm the breed with a certificate, or forward the registry email.
        </button>
      )}
      {open && createPortal(
        <Modal label={`Confirm ${horseName}'s breed`} className="gx-layer gx-glass breed-sheet" onClose={() => setOpen(false)}>
          <div className="breed-sheet-body">
            <div>
              <p className="care-kicker">{horseName}</p>
              <h2>Confirm the breed</h2>
            </div>
            <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
            {status === "in_review" && <p className="care-badge is-pending" role="status">In review</p>}
            {status === "no_match" && (
              <p className="care-badge is-bad" role="status">Didn't match{reason ? ` · ${reason}` : ""}</p>
            )}
            <section className="breed-option">
              <p className="care-kicker">Upload certificate</p>
              <label className={`breed-drop${fileName ? " has-file" : ""}`}>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  aria-label="Upload certificate"
                  disabled={busy}
                  onChange={(e) => {
                    void upload(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                <span className="reg-photo-mark" aria-hidden="true" />
                <span>
                  <strong>{fileName || "Add a certificate"}</strong>
                  <small>{busy ? "Sending…" : "A photo or PDF from your camera or files. Stayblz does not send it to the registry."}</small>
                </span>
              </label>
            </section>
            <section className="breed-option">
              <p className="care-kicker">Forward the confirmation email</p>
              <p className="care-note">Forward the registry's confirmation to this address from your own mail.</p>
              {address ? (
                <div className="breed-address">
                  <p>{address}</p>
                  <button type="button" className="cm-btn breed-copy-btn" onClick={() => void copyAddress()}>{copied ? "Copied" : "Copy"}</button>
                </div>
              ) : (
                <p className="care-note" role="status">The forwarding address will show here when it is ready.</p>
              )}
            </section>
            {error && <p className="cm-error" role="alert">{error}</p>}
            <button type="button" className="cm-btn" onClick={() => setOpen(false)}>Close</button>
          </div>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
