import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStableBilling } from "./stableBillingApi";

type PassThroughLine = { horseName: string; description: string; costCents: number; horseId: string | null };

type PendingWrite =
  | { kind: "day-rate"; title: string; summary: string; confirmLabel: string; dayRateCents: number }
  | { kind: "pass-through"; title: string; summary: string; confirmLabel: string; line: PassThroughLine }
  | { kind: "late-fee"; title: string; summary: string; confirmLabel: string }
  | { kind: "apply-late-fees"; title: string; summary: string; confirmLabel: string };

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Day rates, pass-through bills, and late fees. Writes wait for a confirm card. */
export default function BarnBillingExtras() {
  const billing = useStableBilling();
  const [dayRate, setDayRate] = useState("95");
  const [bill, setBill] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    billing.dayRates().then((data) => setNote(data.explanation)).catch(() => undefined);
    billing.lateFees().then((data) => setNote((current) => current || data.explanation)).catch(() => undefined);
  }, [billing]);

  async function confirmWrite() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      if (pending.kind === "day-rate") {
        await billing.saveDayRates({ dayRateCents: pending.dayRateCents });
        setNote("Day rate saved.");
      } else if (pending.kind === "pass-through") {
        const line = pending.line;
        await billing.savePassThrough({
          horseId: line.horseId,
          horseName: line.horseName,
          description: line.description,
          costCents: line.costCents,
          category: "vet",
          markupBps: 0,
        });
        setNote(pending.summary || "Pass-through charge saved.");
      } else if (pending.kind === "late-fee") {
        await billing.saveLateFees({ kind: "flat", amountCents: 2500, graceDays: 5, standingRule: false });
        setNote("Late-fee rule saved. Fees still wait for approval.");
      } else {
        await billing.applyLateFees();
        setNote("Approved late fees were added as their own invoices.");
      }
      setPending(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function previewPassThrough() {
    setError("");
    try {
      const read = await billing.readPassThrough(bill);
      const line = read.lines[0];
      if (!line) throw new Error("Add a horse name and an amount.");
      setPending({
        kind: "pass-through",
        title: "Save this pass-through bill?",
        summary: `${line.horseName}: ${line.description} ${money(line.costCents)}. Nothing is saved until you confirm.`,
        confirmLabel: "Save pass-through bill",
        line,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That bill couldn't be read.");
    }
  }

  return (
    <section className="bl-card gx-glass" aria-labelledby="barn-extras-h">
      <h2 id="barn-extras-h">Day rates, bills, and late fees</h2>
      <p className="bl-muted">{note || "Day rates follow each horse's status. Late fees are a separate invoice line, not a card surcharge."}</p>
      <label>
        Day rate
        <input value={dayRate} onChange={(e) => setDayRate(e.target.value)} inputMode="decimal" />
      </label>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          const dayRateCents = Math.round(Number(dayRate) * 100);
          setPending({
            kind: "day-rate",
            title: "Save this day rate?",
            summary: `The barn day rate becomes ${money(dayRateCents)}. Nothing is saved until you confirm.`,
            confirmLabel: "Save day rate",
            dayRateCents,
          });
        }}
      >
        Save day rate
      </button>
      <label>
        Vet, farrier, or shipping bill
        <textarea value={bill} onChange={(e) => setBill(e.target.value)} rows={3} placeholder="Golden Gate exam $120" />
      </label>
      <button type="button" className="btn btn-quiet" onClick={() => void previewPassThrough()}>
        Save pass-through bill
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() =>
          setPending({
            kind: "late-fee",
            title: "Save this late-fee rule?",
            summary: "A $25.00 late fee after 5 days. Fees still wait for approval. Nothing is saved until you confirm.",
            confirmLabel: "Save late-fee rule",
          })
        }
      >
        Save $25 late fee after 5 days
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() =>
          setPending({
            kind: "apply-late-fees",
            title: "Approve late fees?",
            summary: "Approved late fees become their own invoices. Nothing is saved until you confirm.",
            confirmLabel: "Approve late fees",
          })
        }
      >
        Approve late fees
      </button>
      {pending && (
        <div className="anna-card" role="group" aria-label="Confirm barn billing change">
          <strong>{pending.title}</strong>
          <p>{pending.summary}</p>
          <div className="anna-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirmWrite()}>
              {pending.confirmLabel}
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <p>
        <Link to="/workspace/billing/statements">Owner statements</Link>
      </p>
      {error && <p className="bl-error" role="alert">{error}</p>}
    </section>
  );
}
