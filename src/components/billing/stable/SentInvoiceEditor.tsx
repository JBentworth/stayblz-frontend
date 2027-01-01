import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useConfirm } from "../../ui/Confirm";
import { CHARGE_CATEGORIES, categoryLabel, centsToInput, money, parseDollars, percent, type Invoice } from "../billingApi";
import { useLoad } from "../useLoad";
import { lineAmount } from "./InvoiceEditor";
import { invoiceEditErrorMessage, isInvoiceChanged, sentInvoiceSaveConfirm, unitCentsForKeptTotal } from "./invoiceEdit";
import { useStableBilling, type HorseOwners, type LineDraft } from "./stableBillingApi";
import { displayHorseName } from "../../../nominations/horseName";

type Row = {
  key: string;
  category: string;
  description: string;
  quantity: string;
  price: string;
  taxable: boolean;
  horseId: string;
  serviceOn: string;
  shareBps: number | null;
  chargeId: string | null;
  horseName: string;
  originalQty: number | null;
  originalAmount: number | null;
};

let rowSeq = 0;
const blankRow = (): Row => ({
  key: `r${++rowSeq}`,
  category: "training",
  description: "",
  quantity: "1",
  price: "",
  taxable: false,
  horseId: "",
  serviceOn: "",
  shareBps: null,
  chargeId: null,
  horseName: "",
  originalQty: null,
  originalAmount: null,
});

const toRow = (l: NonNullable<Invoice["lines"]>[number]): Row => ({
  key: `r${++rowSeq}`,
  category: l.category,
  description: l.description,
  quantity: String(l.quantity),
  price: centsToInput(Math.abs(l.unit)),
  taxable: l.taxable,
  horseId: l.horseId ?? "",
  serviceOn: l.serviceOn ?? "",
  shareBps: l.shareBps,
  chargeId: l.chargeId,
  horseName: l.horseName ?? "",
  originalQty: l.quantity,
  originalAmount: l.amount,
});

function rowsFrom(invoice: Invoice): Row[] {
  const rows = (invoice.lines ?? []).map(toRow);
  return rows.length ? rows : [blankRow()];
}

function keepTotalAction(row: Row, quantity: number) {
  if (row.originalQty == null || row.originalAmount == null) return "";
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity === row.originalQty) return "";
  const kept = unitCentsForKeptTotal(row.originalAmount, quantity, row.shareBps, row.category === "credit", lineAmount);
  const original = money(row.originalAmount);
  return kept.resulting === row.originalAmount ? `Keep ${original} total` : `Keep ${original} total (${money(kept.resulting)})`;
}

/** Edit a sent, unpaid Barn Office invoice. Client stays locked. Number, status, and pay link stay. */
export default function SentInvoiceEditor({
  invoice,
  onSaved,
  onCancel,
}: {
  invoice: Invoice;
  onSaved: (saved: Invoice) => void;
  onCancel: () => void;
}) {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const horses = useLoad(() => billing.horses().then((r) => r.horses), [billing]);
  const [current, setCurrent] = useState(invoice);
  const [dueOn, setDueOn] = useState(invoice.dueOn ?? "");
  const [memo, setMemo] = useState(invoice.memo ?? "");
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(invoice));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);

  const parsed = rows.map((r) => {
    const q = Number(r.quantity);
    const p = parseDollars(r.price);
    const unit = p === null ? null : r.category === "credit" ? -Math.abs(p) : Math.abs(p);
    return { row: r, quantity: q, unit, amount: unit === null || !Number.isFinite(q) ? 0 : lineAmount(q, unit, r.shareBps) };
  });
  const subtotal = parsed.reduce((n, p) => n + p.amount, 0);
  const taxBps = current.taxRateBps || 0;
  const taxable = parsed.filter((p) => p.row.taxable).reduce((n, p) => n + p.amount, 0);
  const tax = taxable > 0 && Number.isFinite(taxBps) ? Math.floor((taxable * taxBps + 5000) / 10000) : 0;
  const total = subtotal + tax;
  const horseList: HorseOwners[] = horses.data ?? [];
  const who = current.billTo?.name || "the client";

  const setRow = (key: string, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function lines(): LineDraft[] {
    return parsed.map((p, i) => {
      const description = p.row.description.trim();
      if (description.length < 1 || description.length > 200) throw new Error(`Line ${i + 1}: add a description of 1 to 200 characters.`);
      if (!Number.isFinite(p.quantity) || p.quantity <= 0 || p.quantity > 10000 || Math.round(p.quantity * 100) !== p.quantity * 100) {
        throw new Error(`Line ${i + 1}: the quantity must be above 0, at most 10,000, with up to 2 decimals.`);
      }
      if (p.unit === null) throw new Error(`Line ${i + 1}: enter a price like 95.00.`);
      const serviceOn = (p.row.serviceOn || "").slice(0, 10);
      return {
        category: p.row.category,
        description,
        quantity: p.quantity,
        unitCents: p.unit,
        taxable: p.row.taxable,
        horseId: p.row.horseId || null,
        serviceOn: /^\d{4}-\d{2}-\d{2}$/.test(serviceOn) ? serviceOn : null,
        shareBps: p.row.shareBps,
        chargeId: p.row.chargeId,
      };
    });
  }

  async function reloadInvoice() {
    setBusy(true);
    setError("");
    try {
      const next = (await billing.invoice(current.id)).invoice;
      setCurrent(next);
      setDueOn(next.dueOn ?? "");
      setMemo(next.memo ?? "");
      setRows(rowsFrom(next));
      setChanged(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The invoice couldn't be reloaded.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    setError("");
    let bodyLines: LineDraft[];
    try {
      bodyLines = lines();
      if (total < 0) throw new Error("The total can't be below zero.");
    } catch (e) {
      return setError(e instanceof Error ? e.message : "Check the invoice.");
    }
    if (typeof current.updatedAt !== "string" || !current.updatedAt) {
      setChanged(true);
      return setError("Reload the invoice and try again so this edit does not overwrite someone else's change.");
    }
    const ok = await confirm(sentInvoiceSaveConfirm({ number: current.number, oldTotal: current.total, newTotal: total }));
    if (!ok) return;
    setBusy(true);
    try {
      const saved = (
        await billing.saveInvoice(current.id, {
          confirm: true,
          updatedAt: current.updatedAt,
          lines: bodyLines,
          memo,
          dueOn: dueOn || null,
        })
      ).invoice;
      try {
        onSaved((await billing.invoice(saved.id)).invoice);
      } catch {
        onSaved(saved);
      }
    } catch (e) {
      if (isInvoiceChanged(e)) setChanged(true);
      setError(invoiceEditErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const taxLabel = useMemo(() => (taxBps ? `${(taxBps / 100).toFixed(2).replace(/\.?0+$/, "")}%` : ""), [taxBps]);

  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-sent-edit-h">
      <div className="bl-card-head">
        <h2 id="sb-sent-edit-h">Edit {current.number ?? "invoice"}</h2>
        <p className="bl-hint">The invoice number, status, and pay link stay the same. The client isn't notified.</p>
      </div>
      {horses.error && (
        <p className="bl-error" role="alert">
          {horses.error}
        </p>
      )}
      <form
        className="bl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="bl-row2">
          <div className="bl-field">
            <span>Bill to</span>
            <p className="bl-locked-client">{who}</p>
            <p className="bl-hint">The client on a sent invoice stays the same.</p>
          </div>
          <label className="bl-field">
            <span className="ld-label">
              Due date <em>Optional: your usual terms</em>
            </span>
            <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} disabled={busy} />
          </label>
        </div>

        <fieldset className="bl-lines-edit" disabled={busy}>
          <legend>Lines</legend>
          {rows.map((r, i) => {
            const p = parsed[i];
            return (
              <div className="bl-line-row" key={r.key}>
                <label className="bl-field">
                  <span>Type</span>
                  <select value={r.category} onChange={(e) => setRow(r.key, { category: e.target.value })}>
                    {CHARGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {categoryLabel[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="bl-field bl-line-desc-field">
                  <span>Description</span>
                  <input
                    value={r.description}
                    maxLength={200}
                    onChange={(e) => setRow(r.key, { description: e.target.value })}
                    placeholder={r.category === "training" ? "Day rate, November" : ""}
                  />
                </label>
                <label className="bl-field">
                  <span className="ld-label">
                    Horse <em>Optional</em>
                  </span>
                  <select
                    value={r.horseId}
                    onChange={(e) => {
                      const horseId = e.target.value;
                      const named = horseList.find((h) => h.id === horseId);
                      setRow(r.key, { horseId, horseName: named?.name ?? (horseId ? r.horseName : "") });
                    }}
                  >
                    <option value="">{horses.data && horseList.length === 0 && !r.horseId ? "No horses yet" : "—"}</option>
                    {r.horseId && !horseList.some((h) => h.id === r.horseId) && <option value={r.horseId}>{displayHorseName(r.horseName) || "Saved horse"}</option>}
                    {horseList.map((h) => (
                      <option key={h.id} value={h.id}>
                        {displayHorseName(h.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="bl-field bl-line-qty">
                  <span>Qty</span>
                  <input inputMode="decimal" value={r.quantity} onChange={(e) => setRow(r.key, { quantity: e.target.value.replace(/[^\d.]/g, "") })} />
                </label>
                <label className="bl-field bl-line-price">
                  <span>{r.category === "credit" ? "Credit each ($)" : "Price each ($)"}</span>
                  <input inputMode="decimal" value={r.price} onChange={(e) => setRow(r.key, { price: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="0.00" />
                </label>
                <div className="bl-line-total">
                  <span className="bl-label">Amount</span>
                  <strong>{money(p.amount)}</strong>
                  {r.shareBps ? <small>{percent(r.shareBps)} share</small> : null}
                </div>
                <label className="bl-check bl-line-tax">
                  <input type="checkbox" checked={r.taxable} onChange={(e) => setRow(r.key, { taxable: e.target.checked })} />
                  <span>Taxed</span>
                </label>
                <button
                  type="button"
                  className="btn btn-quiet bl-line-remove"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}
                  disabled={rows.length === 1}
                >
                  Remove
                </button>
                {keepTotalAction(r, p.quantity) && (
                  <button
                    type="button"
                    className="btn btn-quiet bl-line-keep-total"
                    onClick={() => {
                      const kept = unitCentsForKeptTotal(r.originalAmount ?? 0, p.quantity, r.shareBps, r.category === "credit", lineAmount);
                      setRow(r.key, { price: centsToInput(Math.abs(kept.unitCents)) });
                    }}
                  >
                    {keepTotalAction(r, p.quantity)}
                  </button>
                )}
              </div>
            );
          })}
          <button type="button" className="btn btn-quiet" onClick={() => setRows((list) => [...list, blankRow()])} disabled={rows.length >= 100}>
            Add line
          </button>
          {horses.data && horseList.length === 0 && (
            <p className="bl-hint">
              No horses in this stable yet. Horse is optional on a line. <Link to="/inventory?new=1">Add a horse in Inventory</Link>
            </p>
          )}
        </fieldset>

        <label className="bl-field">
          <span className="ld-label">
            Note to the client <em>Optional</em>
          </span>
          <textarea
            value={memo}
            maxLength={1000}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="Thank you! Questions about this bill? Message us in Stayblz Chat."
            disabled={busy}
          />
        </label>

        <dl className="bl-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(subtotal)}</dd>
          </div>
          {tax > 0 && (
            <div>
              <dt>Tax ({taxLabel})</dt>
              <dd>{money(tax)}</dd>
            </div>
          )}
          <div className="is-total">
            <dt>Total</dt>
            <dd>{money(total)}</dd>
          </div>
        </dl>
        {error && (
          <p className="bl-error" role="alert">
            {error}
          </p>
        )}
        {changed && (
          <p className="bl-hint">
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void reloadInvoice()}>
              Reload invoice
            </button>
          </p>
        )}
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}
