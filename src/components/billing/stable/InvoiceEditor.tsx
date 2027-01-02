import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../../auth";
import { useConfirm } from "../../ui/Confirm";
import { accountDraftKey, useDraft } from "../../ui/useDraft";
import { CHARGE_CATEGORIES, categoryLabel, centsToInput, money, parseDollars, percent, type Invoice } from "../billingApi";
import { useLoad } from "../useLoad";
import ClientDialog from "./ClientDialog";
import SearchPicker from "./SearchPicker";
import { billingList, paymentsReady, useStableBilling, type Client, type HorseOwners, type LineDraft } from "./stableBillingApi";
import { invoiceDraftIsEmpty } from "./invoiceDraft";
import { clientOwesNote, horsePickerGroup, horsesForPicker, usualDueHint } from "./invoiceClient";
import { useFeatures } from "../../../features/flags";
import { ApiError } from "../../../api";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import { usePaidFeature } from "../PaidFeature";
import NoteDraft, { clearNoteDraft } from "../../../ai/NoteDraft";
import { draftSendConfirmMessage } from "./invoiceEdit";
import { displayHorseName } from "../../../nominations/horseName";

type Row = { key: string; category: string; description: string; quantity: string; price: string; taxable: boolean; horseId: string; serviceOn: string; shareBps: number | null; chargeId: string | null };
type Form = { clientId: string; dueOn: string; memo: string; taxRate: string; allowCard: boolean; allowBank: boolean; rows: Row[] };

let rowSeq = 0;
const blankRow = (): Row => ({ key: `r${++rowSeq}`, category: "training", description: "", quantity: "1", price: "", taxable: false, horseId: "", serviceOn: "", shareBps: null, chargeId: null });
/** Same rounding as the server: whole cents, half away from zero. */
export function lineAmount(quantity: number, unitCents: number, shareBps: number | null) {
  const n = Math.round(quantity * 100) * unitCents * (shareBps ?? 10000);
  return Math.sign(n) * Math.floor((Math.abs(n) + 500000) / 1000000);
}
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
});

export default function InvoiceEditor({ invoice, onSaved }: { invoice?: Invoice; onSaved?: (i: Invoice) => void }) {
  const billing = useStableBilling();
  const flags = useFeatures();
  const texting = usePaidFeature("sms");
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const clients = useLoad(async () => {
    if (!billing.stableId) return null;
    return billingList<Client>(await billing.clients(), "clients");
  }, [billing, billing.stableId]);
  const horses = useLoad(async () => {
    if (!billing.stableId) return null;
    return billingList<HorseOwners>(await billing.horses(), "horses");
  }, [billing, billing.stableId]);
  const overview = useLoad(() => billing.overview(), [billing, billing.stableId]);
  const [clientHorses, setClientHorses] = useState<{ horseId: string; name: string }[]>([]);
  const [clientOwed, setClientOwed] = useState<number | null>(null);
  const [addingClient, setAddingClient] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState("");
  const [needPay, setNeedPay] = useState(false);
  const [payTouched, setPayTouched] = useState(false);
  const onlineReady = overview.data ? paymentsReady(overview.data.merchant) : null;

  const initial: Form = useMemo(
    () =>
      invoice
        ? {
            clientId: invoice.clientId ?? "",
            dueOn: invoice.dueOn ?? "",
            memo: invoice.memo,
            taxRate: invoice.taxRateBps ? String(invoice.taxRateBps / 100) : "",
            allowCard: invoice.allowCard,
            allowBank: invoice.allowBank,
            rows: (invoice.lines ?? []).map(toRow),
          }
        : { clientId: params.get("clientId") ?? "", dueOn: "", memo: "", taxRate: "", allowCard: false, allowBank: false, rows: [blankRow()] },
    // The form starts from the invoice it opened with.
    [invoice?.id],
  );
  // Only a brand-new invoice is kept as a draft in this browser (a saved draft lives on the server).
  const draftKey = invoice ? null : accountDraftKey(user?.id, `stable-invoice-${billing.stableId}`);
  // SB-086: only what the person entered counts as a draft; automatic payment defaults and row keys do not.
  const startClientId = initial.clientId;
  const draftIsEmpty = useCallback((value: Form) => invoiceDraftIsEmpty(value, startClientId), [startClientId]);
  const [form, setForm, discard, restored] = useDraft<Form>(draftKey, initial, { isEmpty: draftIsEmpty });
  useEffect(() => {
    if (!form.rows.length) setForm((f) => ({ ...f, rows: [blankRow()] }));
  }, [form.rows.length, setForm]);
  // New invoices follow the barn's payment setup: online methods stay off until clients can actually pay that way.
  useEffect(() => {
    if (invoice || restored || payTouched || onlineReady === null) return;
    const merchant = overview.data?.merchant;
    setForm((f) => ({
      ...f,
      allowCard: onlineReady ? merchant?.accept_card !== false : false,
      allowBank: onlineReady ? merchant?.accept_bank !== false : false,
    }));
  }, [invoice, restored, payTouched, onlineReady, overview.data?.merchant, setForm]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const setRow = (key: string, patch: Partial<Row>) => setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));

  const parsed = form.rows.map((r) => {
    const q = Number(r.quantity);
    const p = parseDollars(r.price);
    const unit = p === null ? null : r.category === "credit" ? -Math.abs(p) : Math.abs(p);
    return { row: r, quantity: q, unit, amount: unit === null || !Number.isFinite(q) ? 0 : lineAmount(q, unit, r.shareBps) };
  });
  const subtotal = parsed.reduce((n, p) => n + p.amount, 0);
  const taxBps = Math.round(Number(form.taxRate || 0) * 100);
  const taxable = parsed.filter((p) => p.row.taxable).reduce((n, p) => n + p.amount, 0);
  const tax = taxable > 0 && Number.isFinite(taxBps) ? Math.floor((taxable * taxBps + 5000) / 10000) : 0;
  const total = subtotal + tax;

  function body() {
    if (!form.clientId) throw new Error("Choose who the invoice is for.");
    const lines: LineDraft[] = parsed.map((p, i) => {
      if (!p.row.description.trim()) throw new Error(`Line ${i + 1}: add a description.`);
      if (!Number.isFinite(p.quantity) || p.quantity <= 0 || Math.round(p.quantity * 100) !== p.quantity * 100) throw new Error(`Line ${i + 1}: the quantity must be a number above 0, with up to 2 decimals.`);
      if (p.unit === null) throw new Error(`Line ${i + 1}: enter a price like 95.00.`);
      return {
        category: p.row.category,
        description: p.row.description.trim(),
        quantity: p.quantity,
        unitCents: p.unit,
        taxable: p.row.taxable,
        horseId: p.row.horseId || null,
        serviceOn: p.row.serviceOn || null,
        shareBps: p.row.shareBps,
        chargeId: p.row.chargeId,
      };
    });
    if (!Number.isFinite(taxBps) || taxBps < 0 || taxBps > 2500) throw new Error("Tax is 0 to 25%.");
    if (total < 0) throw new Error("The total can't be below zero.");
    if (!form.allowCard && !form.allowBank && onlineReady !== false) throw new Error("Allow card or bank payments.");
    return { clientId: form.clientId, lines, memo: form.memo, dueOn: form.dueOn || null, taxRateBps: taxBps, allowCard: form.allowCard, allowBank: form.allowBank };
  }

  async function save(andSend: boolean) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    let b;
    try {
      b = body();
    } catch (e) {
      saving.current = false;
      setBusy(false);
      return setError(e instanceof Error ? e.message : "Check the invoice.");
    }
    if (andSend) {
      const who = clients.data?.find((c) => c.id === form.clientId);
      const ok = await confirm({
        title: `Send ${money(total)} invoice to ${who?.name ?? "the client"}?`,
        message: draftSendConfirmMessage({ onlineReady, email: who?.email, canEdit: invoice?.canEdit }),
        confirmLabel: "Send invoice",
      });
      if (!ok) {
        saving.current = false;
        setBusy(false);
        return;
      }
    }
    try {
      let saved = invoice ? (await billing.saveInvoice(invoice.id, b)).invoice : (await billing.createInvoice(b)).invoice;
      if (!invoice) {
        discard();
        clearNoteDraft(draftKey);
      }
      if (andSend) saved = (await billing.sendInvoice(saved.id)).invoice;
      if (onSaved) onSaved(saved);
      else navigate(`/workspace/billing/invoices/${saved.id}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === "payments_not_set_up") setError("Save payment settings before sending this invoice.");
      else setError(e instanceof Error ? e.message : "The invoice couldn't be saved.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const horseList: HorseOwners[] = horses.data ?? [];
  const clientList: Client[] = clients.data ?? [];
  const overviewKnown = !!overview.data || !!overview.error;
  const selectedClient = clientList.find((c) => c.id === form.clientId);
  const billedIds = new Set(clientHorses.map((h) => h.horseId).filter(Boolean));
  const pickerHorses = horsesForPicker(horseList, form.clientId, clientHorses);
  const owedNote = selectedClient ? clientOwesNote(selectedClient.name, clientOwed ?? selectedClient.owed) : "";
  const termsDays = overview.data?.merchant?.terms_days;
  const moreInUse = !!form.taxRate.trim() || !!form.memo.trim() || form.rows.some((row) => row.taxable);
  const showMore = moreOpen || moreInUse;

  useEffect(() => {
    if (!form.clientId) {
      setClientHorses([]);
      setClientOwed(null);
      return;
    }
    const listed = (clients.data ?? []).find((c) => c.id === form.clientId);
    if (typeof listed?.owed === "number") setClientOwed(listed.owed);
    let cancelled = false;
    void billing
      .client(form.clientId)
      .then((page) => {
        if (cancelled) return;
        setClientOwed(page.totals.owed);
        const billed = new Map<string, { horseId: string; name: string }>();
        for (const horse of page.horses) billed.set(horse.horseId, { horseId: horse.horseId, name: horse.name });
        for (const invoice of page.invoices) {
          for (const line of invoice.lines ?? []) {
            if (line.horseId) billed.set(line.horseId, { horseId: line.horseId, name: line.horseName || "Horse" });
          }
        }
        setClientHorses([...billed.values()]);
      })
      .catch(() => {
        if (!cancelled && typeof listed?.owed !== "number") setClientOwed(null);
      });
    return () => {
      cancelled = true;
    };
  }, [billing, form.clientId, clients.data]);

  return (
    <section className="bl-card gx-glass" aria-labelledby={invoice ? "sb-edit-h" : undefined}>
      {(invoice || (restored && !invoice)) && (
      <div className="bl-card-head">
        {invoice ? <h2 id="sb-edit-h">Edit draft invoice</h2> : null}
        {restored && !invoice && (
          <p className="bl-hint" role="status">
            We kept what you typed.{" "}
            <button
              type="button"
              className="bl-link"
              onClick={() => {
                discard();
                clearNoteDraft(draftKey);
              }}
            >
              Start over
            </button>
          </p>
        )}
      </div>
      )}
      {(clients.error || horses.error) && <p className="bl-error" role="alert">{clients.error || horses.error}</p>}
      <form
        className="bl-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (saving.current || busy) return;
          void save(false);
        }}
      >
        <div className="bl-row2">
          <div className="bl-field">
            <span>Bill to</span>
            <div className="bl-input-with">
              <SearchPicker
                label="Bill to"
                value={form.clientId}
                disabled={busy}
                placeholder={clients.loading || !billing.stableId || clients.data == null ? "Loading clients…" : clientList.length ? "Search clients" : "No clients yet"}
                emptyLabel="No clients match"
                options={clientList.map((c) => ({ id: c.id, label: c.name, hint: c.email || c.phone || undefined }))}
                onChange={(clientId) => set({ clientId })}
              />
              <button type="button" className="btn btn-quiet" onClick={() => setAddingClient(true)} disabled={busy}>
                New client
              </button>
            </div>
            {clients.data && clientList.length === 0 && <p className="bl-hint">No clients yet. Use New client to add the first one.</p>}
            {owedNote ? <p className="bl-hint">{owedNote}</p> : null}
          </div>
          <label className="bl-field">
            <span className="ld-label">
              Due date <em>Optional</em>
            </span>
            <input type="date" value={form.dueOn} onChange={(e) => set({ dueOn: e.target.value })} disabled={busy} />
            <span className="bl-hint">{overviewKnown ? usualDueHint(termsDays, form.dueOn) : "Checking your usual terms…"}</span>
          </label>
        </div>

        {!invoice ? (
          <NoteDraft
            openByDefault={params.get("from") === "note"}
            memoryKey={draftKey ?? ""}
            onManual={() => {
              const field = document.querySelector<HTMLInputElement>("#invoice-lines input[placeholder], #invoice-lines .bl-line-desc-field input");
              field?.focus();
              document.getElementById("invoice-lines")?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}
            onLines={(lines) => {
              setForm((current) => ({
                ...current,
                rows: [
                  ...current.rows.filter((row) => row.description.trim() || row.price.trim()),
                  ...lines.map((line) => ({
                    ...blankRow(),
                    category: line.category,
                    description: line.description,
                    quantity: line.quantity || "1",
                    price: line.price,
                  })),
                ],
              }));
            }}
          />
        ) : null}
        <fieldset id="invoice-lines" className="bl-lines-edit" disabled={busy}>
          <legend>Lines</legend>
          {form.rows.map((r, i) => {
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
                  <input value={r.description} maxLength={200} onChange={(e) => setRow(r.key, { description: e.target.value })} placeholder={r.category === "training" ? "Day rate, November" : ""} />
                </label>
                <div className="bl-field">
                  <span className="ld-label">
                    Horse <em>Optional</em>
                  </span>
                  <SearchPicker
                    label="Horse"
                    value={r.horseId}
                    disabled={busy}
                    allowEmpty
                    emptyOption="No horse"
                    placeholder={horses.loading || !billing.stableId || horses.data == null ? "Loading horses…" : horseList.length === 0 ? "No horses yet" : "Search horses"}
                    emptyLabel="No horses match"
                    options={pickerHorses.map((h) => ({
                      id: h.id,
                      label: displayHorseName(h.name),
                      group: horsePickerGroup(h, form.clientId, billedIds),
                    }))}
                    onChange={(horseId) => setRow(r.key, { horseId })}
                  />
                </div>
                <label className="bl-field bl-line-qty">
                  <span>Qty</span>
                  <input inputMode="decimal" value={r.quantity} onChange={(e) => setRow(r.key, { quantity: e.target.value.replace(/[^\d.]/g, "") })} />
                </label>
                <label className="bl-field bl-line-price">
                  <span>{r.category === "credit" ? "Credit ($)" : "Price ($)"}</span>
                  <input inputMode="decimal" value={r.price} onChange={(e) => setRow(r.key, { price: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="0.00" />
                </label>
                <div className="bl-line-total">
                  <span className="bl-label">Amount</span>
                  <strong>{money(p.amount)}</strong>
                  {r.shareBps && <small>{percent(r.shareBps)} share</small>}
                </div>
                {showMore ? (
                  <label className="bl-check bl-line-tax">
                    <input type="checkbox" checked={r.taxable} onChange={(e) => setRow(r.key, { taxable: e.target.checked })} />
                    <span>Taxed</span>
                  </label>
                ) : null}
                <button
                  type="button"
                  className="btn btn-quiet bl-line-remove"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => setForm((f) => ({ ...f, rows: f.rows.filter((x) => x.key !== r.key) }))}
                  disabled={form.rows.length === 1}
                >
                  Remove
                </button>
              </div>
            );
          })}
          <button type="button" className="btn btn-quiet" onClick={() => setForm((f) => ({ ...f, rows: [...f.rows, blankRow()] }))} disabled={form.rows.length >= 100}>
            Add line
          </button>
          {horses.data && horseList.length === 0 && billing.stableId && (
            <p className="bl-hint">
              No horses in this stable yet. Horse is optional on a line.{" "}
              <Link to="/inventory?new=1">Add a horse</Link>
            </p>
          )}
        </fieldset>

        <div className="bl-row3">
          {showMore ? (
            <label className="bl-field">
              <span className="ld-label">
                Sales tax % <em>Only on lines marked Taxed</em>
              </span>
              <input inputMode="decimal" value={form.taxRate} onChange={(e) => set({ taxRate: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" disabled={busy} />
            </label>
          ) : null}
          {overviewKnown ? (
            <>
              <label className="bl-check">
                <input
                  type="checkbox"
                  checked={form.allowCard}
                  onChange={(e) => {
                    setPayTouched(true);
                    set({ allowCard: e.target.checked });
                  }}
                  disabled={busy}
                />
                <span>Accept cards</span>
              </label>
              <label className="bl-check">
                <input
                  type="checkbox"
                  checked={form.allowBank}
                  onChange={(e) => {
                    setPayTouched(true);
                    set({ allowBank: e.target.checked });
                  }}
                  disabled={busy}
                />
                <span>Accept bank transfer (lowest fee)</span>
              </label>
            </>
          ) : (
            <p className="bl-hint bl-pay-wait">Checking how clients can pay…</p>
          )}
        </div>
        <div className="bl-pay-notice is-quiet">
          {overview.data ? (
            paymentsReady(overview.data.merchant) ? null : (
              <p className="bl-hint">
                Clients can't pay online yet. You can still send this invoice and record cash or checks.{" "}
                {overview.data.role !== "manager" ? <Link to="/workspace/billing/settings">Set up payments</Link> : "Ask the stable's owner to set up payments."}
              </p>
            )
          ) : (
            <p className="bl-hint">{overview.error ? "Payment setup could not be checked." : "Checking payment setup…"}</p>
          )}
        </div>
        {onlineReady === false && (form.allowCard || form.allowBank) && (
          <p className="bl-hint">You can leave these on so the invoice is ready after setup. Until then the pay link tells the client this barn can't take card or bank payments.</p>
        )}
        {!moreInUse ? (
          <button type="button" className="btn btn-quiet bl-more-toggle" aria-expanded={showMore} onClick={() => setMoreOpen((open) => !open)}>
            {showMore ? "Hide more options" : "More options"}
          </button>
        ) : null}
        {showMore ? (
          <label className="bl-field">
            <span className="ld-label">
              Note to the client <em>Optional</em>
            </span>
            <textarea value={form.memo} maxLength={1000} onChange={(e) => set({ memo: e.target.value })} placeholder="Thank you! Questions about this bill? Message us in Stayblz Chat." disabled={busy} />
          </label>
        ) : null}

        <dl className="bl-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(subtotal)}</dd>
          </div>
          {tax > 0 && (
            <div>
              <dt>Tax ({form.taxRate}%)</dt>
              <dd>{money(tax)}</dd>
            </div>
          )}
          <div className="is-total">
            <dt>Total</dt>
            <dd>{money(total)}</dd>
          </div>
        </dl>
        {flags.sms && <SmsNotice />}
        {flags.sms && !clientList.find((c) => c.id === form.clientId)?.phone && form.clientId && <p>This client has no phone number, so a text cannot be sent.</p>}
        <SmsPayLink show={needPay} />
        {error && (
          <p className="bl-error" role="alert">
            {error}
            {error.includes("payment settings") ? (
              <>
                {" "}
                <Link to="/workspace/billing/settings">Open payment settings</Link>
              </>
            ) : null}
          </p>
        )}
        <div className="bl-actions bl-invoice-save">
          <button type="button" className="btn btn-primary" disabled={busy || (!invoice && !overviewKnown)} onClick={() => void save(true)}>
            Save and send
          </button>
          <button type="submit" className="btn" disabled={busy || (!invoice && !overviewKnown)}>
            {busy ? "Saving…" : "Save draft"}
          </button>
          <Link
            className="btn btn-quiet"
            to={invoice ? `/workspace/billing/invoices/${invoice.id}` : "/workspace/billing/invoices"}
            onClick={() => {
              // Cancel abandons a new invoice, so its browser draft goes too.
              if (!invoice) {
                discard();
                clearNoteDraft(draftKey);
              }
            }}
          >
            Cancel
          </Link>
          {flags.sms && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={busy || !clientList.find((c) => c.id === form.clientId)?.phone}
              onClick={() => void (async () => {
                if (saving.current || busy) return;
                setNeedPay(false);
                const who = clientList.find((c) => c.id === form.clientId);
                const ok = await confirm({ title: `Text this invoice to ${who?.name ?? "the client"}?`, message: "The invoice is sent, then a text goes to their phone with the amount and pay link.", confirmLabel: "Send invoice by text" });
                if (!ok) return;
                if (!(await texting.ensure())) return;
                saving.current = true;
                setBusy(true);
                setError("");
                try {
                  let b;
                  try {
                    b = body();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Check the invoice.");
                    return;
                  }
                  let saved = invoice ? (await billing.saveInvoice(invoice.id, b)).invoice : (await billing.createInvoice(b)).invoice;
                  if (!invoice) {
                    discard();
                    clearNoteDraft(draftKey);
                  }
                  if (saved.status === "draft") saved = (await billing.sendInvoice(saved.id)).invoice;
                  await billing.sendInvoiceSms(saved.id);
                  if (onSaved) onSaved(saved);
                  else navigate(`/workspace/billing/invoices/${saved.id}`, { replace: true });
                } catch (e) {
                  if (smsBlock(e) || (e instanceof ApiError && e.code === "PAYMENT_METHOD_REQUIRED")) setNeedPay(true);
                  setError(e instanceof Error ? e.message : "The text could not be sent.");
                } finally {
                  saving.current = false;
                  setBusy(false);
                }
              })()}
            >
              Send invoice by text
            </button>
          )}
        </div>
      </form>
      {addingClient && (
        <ClientDialog
          onClose={() => setAddingClient(false)}
          onSaved={(c) => {
            setAddingClient(false);
            void clients.reload().then(() => set({ clientId: c.id }));
          }}
        />
      )}
    </section>
  );
}
