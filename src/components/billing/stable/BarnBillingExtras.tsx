import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStableBilling } from "./stableBillingApi";

/** Day rates, pass-through bills, and late fees. Writes wait for confirm. */
export default function BarnBillingExtras() {
  const billing = useStableBilling();
  const [dayRate, setDayRate] = useState("95");
  const [bill, setBill] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    billing.dayRates().then((data) => setNote(data.explanation)).catch(() => undefined);
    billing.lateFees().then((data) => setNote((current) => current || data.explanation)).catch(() => undefined);
  }, [billing]);

  async function run(work: () => Promise<unknown>, ok: string) {
    setError("");
    try {
      await work();
      setNote(ok);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't save.");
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
      <button type="button" className="btn btn-primary" onClick={() => void run(() => billing.saveDayRates({ dayRateCents: Math.round(Number(dayRate) * 100) }), "Day rate saved.")}>
        Save day rate
      </button>
      <label>
        Vet, farrier, or shipping bill
        <textarea value={bill} onChange={(e) => setBill(e.target.value)} rows={3} placeholder="Golden Gate exam $120" />
      </label>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() =>
          void billing.readPassThrough(bill).then(async (read) => {
            const line = read.lines[0];
            if (!line) throw new Error("Add a horse name and an amount.");
            await billing.savePassThrough({ horseId: line.horseId, horseName: line.horseName, description: line.description, costCents: line.costCents, category: "vet", markupBps: 0 });
            setNote(read.summary || "Pass-through charge saved.");
          }).catch((caught) => setError(caught instanceof Error ? caught.message : "That bill couldn't be read."))
        }
      >
        Save pass-through bill
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => void run(() => billing.saveLateFees({ kind: "flat", amountCents: 2500, graceDays: 5, standingRule: false }), "Late-fee rule saved. Fees still wait for approval.")}>
        Save $25 late fee after 5 days
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => void run(() => billing.applyLateFees(), "Approved late fees were added as their own invoices.")}>
        Approve late fees
      </button>
      <p>
        <Link to="/workspace/billing/statements">Owner statements</Link>
      </p>
      {error && <p className="bl-error" role="alert">{error}</p>}
    </section>
  );
}
