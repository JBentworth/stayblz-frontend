import { useState } from "react";
import { createPortal } from "react-dom";
import { ApiError } from "../../api";
import { nominationsApi } from "../api";
import { moneyCents, todayIso } from "../format";
import { paymentApi, type ManualInput } from "./api";

const METHODS = [
  { id: "check", label: "Check" },
  { id: "track_website", label: "Track website" },
  { id: "cash", label: "Cash" },
  { id: "wire", label: "Wire" },
  { id: "other", label: "Other" },
] as const;

export type SheetInstallment = {
  horseId: string;
  raceId: string;
  deadlineId: string;
  installmentKey: string;
  label: string;
  amountCents: number | null;
  record?: {
    id: string;
    amountCents: number;
    paidOn: string;
    method: string;
    reference: string;
    note: string;
  } | null;
};

/** One tap from an installment. Amount and date start from the schedule and today. */
export default function MarkPaidSheet({ installment, onClose, onSaved }: { installment: SheetInstallment; onClose: () => void; onSaved: () => void }) {
  const existing = installment.record;
  const [amount, setAmount] = useState(existing ? (existing.amountCents / 100).toFixed(2) : installment.amountCents == null ? "" : (installment.amountCents / 100).toFixed(2));
  const [paidOn, setPaidOn] = useState(existing?.paidOn || todayIso());
  const [method, setMethod] = useState(existing?.method || "check");
  const [reference, setReference] = useState(existing?.reference || "");
  const [note, setNote] = useState(existing?.note || "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const dollars = Number(amount);
    if (!Number.isFinite(dollars) || dollars < 0) {
      setError("Enter the amount you paid.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let receiptUrl = "";
      if (file) {
        const saved = await nominationsApi.saveHorseDocument(installment.horseId, installment.raceId, file, "receipt");
        receiptUrl = saved.viewUrl.startsWith("https://") ? saved.viewUrl : `doc:${saved.id}`;
      }
      const body: ManualInput = {
        deadlineId: installment.deadlineId,
        installmentKey: installment.installmentKey,
        amountCents: Math.round(dollars * 100),
        paidOn,
        method,
        reference,
        note,
        ...(receiptUrl ? { receiptUrl } : {}),
      };
      if (existing?.id) await paymentApi.update(existing.id, body);
      else await paymentApi.create(installment.horseId, body);
      onSaved();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That payment couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="nom-sheet-back" role="presentation" onClick={onClose}>
      <div className="nom-sheet gx-glass nom-pay-sheet" role="dialog" aria-labelledby="mark-paid-title" onClick={(event) => event.stopPropagation()}>
        <div className="nom-sheet-bar">
          <h2 id="mark-paid-title">{existing ? "Edit payment" : "Mark as paid"}</h2>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={onClose}>Close</button>
        </div>
        <p className="nom-meta">{installment.label}</p>
        {installment.amountCents == null ? <p className="nom-meta">The schedule does not state an amount.</p> : <p className="nom-meta">Schedule amount {moneyCents(installment.amountCents)}</p>}
        <label className="nom-field">Amount paid
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className="nom-field">Date paid
          <input type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
        </label>
        <div className="nom-method" role="group" aria-label="How you paid">
          {METHODS.map((item) => (
            <button key={item.id} type="button" aria-pressed={method === item.id} onClick={() => setMethod(item.id)}>{item.label}</button>
          ))}
        </div>
        <label className="nom-field">Check or confirmation number
          <input value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <label className="nom-field">Note
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <label className="nom-field">Receipt
          <input type="file" accept="image/*,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </label>
        {error ? <p className="nom-error" role="alert">{error}</p> : null}
        <button type="button" className="nom-btn" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>,
    document.body,
  );
}
