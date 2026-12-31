import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { accountDraftKey, useDraft } from "../ui/useDraft";
import { CLAIM_STATUS_LABEL, claimConflictMessage } from "./listing";
import type { ClaimInput, MyClaimRef, StallionClaim } from "./types";

interface ClaimForm {
  confirm: boolean;
  scope: "farm" | "stallion";
  contactName: string;
  roleAtFarm: string;
  phone: string;
  email: string;
  website: string;
  evidence: string;
  note: string;
}

const EMPTY: ClaimForm = {
  confirm: false,
  scope: "farm",
  contactName: "",
  roleAtFarm: "",
  phone: "",
  email: "",
  website: "",
  evidence: "",
  note: "",
};

/**
 * Claim a farm (every unclaimed stallion there) or one horse.
 * `onSubmit` posts to the stallion or farm claim route.
 */
export default function ClaimDialog({
  title,
  farmWide = true,
  chooseScope = true,
  draftKey,
  onSubmit,
  onClose,
  onSent,
}: {
  title: string;
  /** When false, the claim is this horse only (he has no farm record). */
  farmWide?: boolean;
  /** Farm page claims the whole farm. A stallion page can offer this horse only. */
  chooseScope?: boolean;
  draftKey: string;
  onSubmit: (body: ClaimInput) => Promise<StallionClaim>;
  onClose: () => void;
  onSent: (claim: StallionClaim) => void;
}) {
  const { user } = useAuth();
  const [form, setForm, clearDraft, restored] = useDraft<ClaimForm>(accountDraftKey(user?.id, draftKey), {
    ...EMPTY,
    scope: farmWide ? "farm" : "stallion",
    contactName: user?.displayName ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof ClaimForm>(key: K, value: ClaimForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const scopeIsFarm = farmWide && (!chooseScope || form.scope === "farm");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.confirm) return setError("Confirm that you represent this farm and the stallions standing there, and that these details are true.");
    if (form.contactName.trim().length < 2) return setError("Your name needs at least 2 characters.");
    if (form.roleAtFarm.trim().length < 2) return setError("Your role at the farm needs at least 2 characters.");
    const phone = form.phone.trim();
    const email = form.email.trim();
    const evidence = form.evidence.trim();
    if (phone) {
      const digits = phone.replace(/\D/g, "").length;
      if (!/^[0-9+().\-\s]+$/.test(phone) || digits < 7 || digits > 15) return setError("Check the phone number.");
    }
    if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) return setError("Check your email.");
    if (!phone && !email && !evidence) return setError("Add a phone number, an email, or a short note on how Stayblz can confirm you represent this farm.");
    const scope = !farmWide ? "stallion" : chooseScope ? form.scope : "farm";
    setBusy(true);
    setError("");
    try {
      const claim = await onSubmit({
        confirm: true,
        contactName: form.contactName.trim(),
        roleAtFarm: form.roleAtFarm.trim(),
        phone,
        email,
        website: form.website.trim(),
        evidence,
        note: form.note.trim(),
        ...(scope === "stallion" ? { scope: "stallion" } : {}),
      });
      clearDraft();
      onSent(claim);
    } catch (err) {
      setError(claimConflictMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label={`Claim ${title}`} className="gx-layer modal-wide">
      <DialogHead kicker="Stayblz Stallions" title={`Claim ${title}`} onClose={onClose} />
      <form className="dlg st-request" onSubmit={submit} noValidate>
        <p className="dlg-text">
          {farmWide && scopeIsFarm
            ? "This asks Stayblz to give you the farm and every stallion there that nobody has claimed yet. Horses that already have an owner stay with them."
            : "This asks Stayblz to give you this stallion only. Other horses at the farm stay as they are."}{" "}
          Once Stayblz approves the claim, you can upload photos and fill in missing details.
        </p>
        {restored && (
          <p className="st-muted">
            We kept what you typed.{" "}
            <button type="button" className="st-link" onClick={clearDraft}>
              Start again
            </button>
          </p>
        )}
        {farmWide && chooseScope && (
          <fieldset className="st-fieldset">
            <legend>What you're claiming</legend>
            <label className="st-check">
              <input type="radio" name="claim-scope" checked={form.scope === "farm"} disabled={busy} onChange={() => set("scope", "farm")} />
              The whole farm
            </label>
            <label className="st-check">
              <input type="radio" name="claim-scope" checked={form.scope === "stallion"} disabled={busy} onChange={() => set("scope", "stallion")} />
              This stallion only
            </label>
          </fieldset>
        )}
        {!farmWide && <p className="st-muted">This stallion isn't attached to a farm, so the claim is for him only.</p>}
        <div className="st-grid-2">
          <label className="st-field">
            <span>Your name</span>
            <input value={form.contactName} maxLength={120} disabled={busy} onChange={(e) => set("contactName", e.target.value)} />
          </label>
          <label className="st-field">
            <span>Your role at the farm</span>
            <input value={form.roleAtFarm} maxLength={80} placeholder="Farm manager" disabled={busy} onChange={(e) => set("roleAtFarm", e.target.value)} />
          </label>
          <label className="st-field">
            <span>Phone</span>
            <input type="tel" value={form.phone} maxLength={30} autoComplete="tel" disabled={busy} onChange={(e) => set("phone", e.target.value)} />
          </label>
          <label className="st-field">
            <span>Email</span>
            <input type="email" value={form.email} maxLength={120} autoComplete="email" disabled={busy} onChange={(e) => set("email", e.target.value)} />
          </label>
        </div>
        <label className="st-field">
          <span>
            Website <em>Optional</em>
          </span>
          <input value={form.website} maxLength={300} placeholder="https://" disabled={busy} onChange={(e) => set("website", e.target.value)} />
        </label>
        <label className="st-field">
          <span>How Stayblz can confirm you represent this farm</span>
          <textarea rows={3} maxLength={1000} value={form.evidence} disabled={busy} onChange={(e) => set("evidence", e.target.value)} />
        </label>
        <p className="st-muted">Add a phone number, an email, or that note. One of them is enough.</p>
        <label className="st-field">
          <span>
            Note <em>Optional</em>
          </span>
          <textarea rows={2} maxLength={1000} value={form.note} disabled={busy} onChange={(e) => set("note", e.target.value)} />
        </label>
        <label className="st-check st-confirm">
          <input type="checkbox" checked={form.confirm} disabled={busy} onChange={(e) => set("confirm", e.target.checked)} />
          I represent this farm and the stallions standing there, and these details are true.
        </label>
        {error && (
          <p className="st-alert is-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Sending…" : "Send claim"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The claim button, a pending hold, and the viewer's own claim. Guests are sent to log in and brought back. */
export function ClaimOffer({
  signedIn,
  loginTo,
  pending,
  mine,
  busy,
  onClaim,
  onWithdraw,
  label = "Claim this stallion / farm",
  children,
}: {
  signedIn: boolean;
  loginTo: string;
  pending: boolean;
  mine?: MyClaimRef | null;
  busy?: boolean;
  onClaim: () => void;
  onWithdraw?: () => void;
  label?: string;
  children?: ReactNode;
}) {
  const minePending = mine?.status === "pending";
  const held = pending || minePending;
  return (
    <div className="st-claim">
      {mine && (
        <p className="st-muted">
          Your claim is {CLAIM_STATUS_LABEL[mine.status] ?? mine.status}
          {mine.scope === "farm" ? " (the whole farm)" : " (this stallion)"}.
        </p>
      )}
      {children}
      {!signedIn ? (
        <Link to="/login" state={{ destination: loginTo }} className="btn btn-primary">
          {`Log in to ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
        </Link>
      ) : held ? (
        <button type="button" className="btn btn-primary" disabled>
          Claim pending
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={onClaim}>
          {label}
        </button>
      )}
      {signedIn && minePending && onWithdraw && (
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onWithdraw}>
          {busy ? "Withdrawing…" : "Withdraw claim"}
        </button>
      )}
    </div>
  );
}
