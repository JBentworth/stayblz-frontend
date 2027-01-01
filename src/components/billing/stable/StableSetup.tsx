import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import CardFields, { emptyCard, type FieldsHandle } from "../CardFields";
import TestModeNotice from "../TestModeNotice";
import { money, percent } from "../billingApi";
import { ApiError } from "../../../api";
import { rememberProcessor, useProcessor } from "../processor/processor";
import { useLoad } from "../useLoad";
import PaymentsNotice from "./PaymentsNotice";
import { paymentsReady, useStableBilling, type Rate } from "./stableBillingApi";
import { SETUP_TIMING_NOTE } from "./payouts";

const FEE_ROWS = [
  { id: "card", label: "Card (online or link)" },
  { id: "bank", label: "Bank transfer (ACH)" },
  { id: "keyed", label: "Card typed in (phone)" },
  { id: "reader", label: "Card reader (in person)" },
] as const;

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_REQUIRED = "Enter an email address. Stripe needs it to set up this stable's payments account.";

/** Same cleanup the API uses: trim, drop a slash, and keep 22 characters without a trailing space. */
function cleanStatementName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[<>\\'"*]/g, "")
    .replace(/[^A-Za-z0-9 .,&/-]/g, "")
    .replace(/\//g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, 22)
    .trim();
}

function rateText(r: Rate) {
  return `${percent(r.bps)}${r.fixed ? ` + ${money(r.fixed)}` : ""}${r.cap ? ` (max ${money(r.cap)})` : ""}`;
}

function FeeSchedule({ fees }: { fees: Record<"card" | "bank" | "keyed" | "reader", Rate> | null | undefined }) {
  if (!fees || FEE_ROWS.some(({ id }) => !fees[id] || typeof fees[id].bps !== "number")) {
    return <p className="bl-muted">Stayblz's fee schedule couldn't be loaded. Refresh the page to see the current amounts.</p>;
  }
  return (
    <div className="bl-card-note" aria-labelledby="sb-setup-fees-h">
      <strong id="sb-setup-fees-h">Stayblz fees on payments made through Stayblz</strong>
      <p className="bl-muted">Taken from each payment your clients make through Stayblz. No monthly fee. Cash and checks you record are free.</p>
      <ul className="bl-list">
        {FEE_ROWS.map(({ id, label }) => (
          <li key={id}>
            <span className="bl-list-main">
              <strong>{label}</strong>
            </span>
            <span className="bl-amount">{rateText(fees[id])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Payments setup for the stable (owner only): who the money goes to, how invoices look, the payout bank.
 * With a real processor the owner also finishes the processor's own setup (identity, payout bank) on its pages:
 * "Finish setup" → the processor → back here; the processor then switches card/bank payments on.
 */
export default function StableSetup({ role, onSaved }: { role: string; onSaved: () => void }) {
  const billing = useStableBilling();
  const setup = useLoad(() => billing.setup(), [billing]);
  const overview = useLoad(() => billing.overview(), [billing]);
  const [form, setForm] = useState<null | { legalName: string; businessType: "individual" | "company"; email: string; phone: string; statementName: string; invoicePrefix: string; termsDays: string; defaultMemo: string; acceptCard: boolean; acceptBank: boolean; passCardFees: boolean }>(null);
  const [bank, setBank] = useState(emptyCard("bank"));
  const [changeBank, setChangeBank] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [statementNote, setStatementNote] = useState("");
  const [bankField, setBankField] = useState<string>();
  const [errorField, setErrorField] = useState("");
  const [notice, setNotice] = useState("");
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");
  const [linking, setLinking] = useState(false);
  const bankFields = useRef<FieldsHandle>(null);
  const processor = useProcessor();
  const owner = role === "owner";

  useEffect(() => rememberProcessor(setup.data?.processor), [setup.data]);
  // Back from the processor's onboarding: ask straight away whether payments are on (its webhook also tells us).
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !setup.data?.merchant || !new URLSearchParams(window.location.search).has("onboarding")) return;
    asked.current = true;
    void billing
      .refreshSetup()
      .then(() => setup.reload())
      .catch(() => undefined);
  }, [setup.data, billing]);

  async function finishSetup() {
    setError("");
    setLinking(true);
    try {
      const { url } = await billing.onboarding();
      // Only ever leave Stayblz for the processor's own https page.
      if (url && /^https:\/\//.test(url)) return window.location.assign(url);
      await billing.refreshSetup().catch(() => undefined);
      await setup.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The payment processor couldn't be reached. Try again in a minute.");
    } finally {
      setLinking(false);
    }
  }

  useEffect(() => {
    if (!setup.data || form) return;
    const m = setup.data.merchant;
    const s = setup.data.suggested;
    setForm({
      legalName: m?.legal_name ?? s.legalName,
      businessType: m?.business_type ?? "company",
      email: m?.email ?? "",
      phone: m?.phone ?? "",
      statementName: cleanStatementName(m?.statement_name ?? s.statementName),
      invoicePrefix: m?.invoice_prefix ?? s.invoicePrefix,
      termsDays: String(m?.terms_days ?? 15),
      defaultMemo: m?.default_memo ?? "",
      acceptCard: m?.accept_card ?? true,
      acceptBank: m?.accept_bank ?? true,
      passCardFees: typeof m?.pass_card_fees === "boolean" ? m.pass_card_fees : typeof (m as { passCardFees?: boolean } | null)?.passCardFees === "boolean" ? !!(m as { passCardFees?: boolean }).passCardFees : true,
    });
    setChangeBank(!m?.payout?.last4);
  }, [setup.data, form]);

  useEffect(() => {
    if (typeof setup.data?.payPreviewMessage === "string") setPreviewMessage(setup.data.payPreviewMessage);
  }, [setup.data?.payPreviewMessage]);

  if (setup.error && !setup.data) return <p className="bl-error" role="alert">{setup.error}</p>;
  if (!setup.data || !form) return <p className="bl-muted" role="status">Loading…</p>;
  const merchant = setup.data.merchant;
  const needsNewSetup = setup.data.needsNewSetup === true;
  const canEditPreviewMessage = role === "owner" || role === "manager";
  const showPreviewMessage = !!merchant && typeof setup.data.payPreviewMessage === "string";
  const set = (patch: Partial<NonNullable<typeof form>>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function savePreviewMessage() {
    setPreviewError("");
    setPreviewNotice("");
    const next = previewMessage.replace(/[\r\n]/g, "").slice(0, 80);
    setPreviewMessage(next);
    setPreviewBusy(true);
    try {
      const saved = await billing.savePayPreviewMessage(next);
      setPreviewMessage(saved.payPreviewMessage);
      setPreviewNotice(saved.payPreviewMessage ? "Saved." : "Saved. Shared invoice links will hide the message.");
    } catch (err) {
      if (err instanceof ApiError && (err.code === "schema_pending" || err.status === 503)) {
        setPreviewError("Invoice preview messages are not available yet.");
      } else if (err instanceof ApiError && (err.code === "payments_not_set_up" || err.status === 409)) {
        setPreviewError("Save the payment settings first.");
      } else if (err instanceof ApiError && (err.code === "invalid_input" || err.status === 400)) {
        setPreviewError(err.message || "That message can't be saved.");
      } else {
        setPreviewError(err instanceof Error ? err.message : "The message couldn't be saved.");
      }
    } finally {
      setPreviewBusy(false);
    }
  }

  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-setup-h">
      <h2 id="sb-setup-h">{needsNewSetup ? "Redo payments setup" : merchant ? "Payments settings" : "Set up payments"}</h2>
      {!owner && <p className="bl-muted">Only the stable's owner can change these.</p>}
      <TestModeNotice />
      {needsNewSetup && (
        <div className="bl-card-note" role="status">
          <strong>Finish payments setup again</strong>
          <p className="bl-muted">
            This stable set up payments before Stayblz switched to the current processor. Save these settings, then finish setup with {processor.label} so clients can pay by card or bank.
            You can still send invoices and record cash and checks.
          </p>
        </div>
      )}
      {!merchant && <PaymentsNotice merchant={null} role={role} showAction={false} />}
      {!needsNewSetup && merchant && (merchant.status !== "active" || merchant.charges_enabled === false) && (
        <div className="bl-card-note" role="status">
          <strong>{merchant.status === "pending" ? "Card and bank payments aren't switched on yet" : "Card and bank payments are paused"}</strong>
          <p className="bl-muted">
            {processor.label} needs {merchant.requirements?.length ? "a few more details" : "you to finish its setup"} before clients can pay by card or bank.
            You can still send invoices and record cash and checks.
          </p>
          {!!merchant.requirements?.length && (
            <ul>
              {merchant.requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          <div className="bl-actions">
            {owner && (
              <button type="button" className="btn btn-primary" onClick={() => void finishSetup()} disabled={linking}>
                {linking ? "Opening…" : `Finish setup with ${processor.label}`}
              </button>
            )}
            <button
              type="button"
              className="btn btn-quiet"
              disabled={linking}
              onClick={() => void billing.refreshSetup().then(() => setup.reload(), (err: unknown) => setError(err instanceof Error ? err.message : "Couldn't check right now."))}
            >
              Check again
            </button>
          </div>
        </div>
      )}
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      <form
        className="bl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBankField(undefined);
          setErrorField("");
          let payoutToken: string | undefined;
          let payoutHolder: string | undefined;
          // A real processor collects the payout bank in its own setup; only the test processor takes it here.
          if (processor.payoutBankInStayblz && changeBank && (bank.routing || bank.account || !merchant?.payout?.last4)) {
            const check = bankFields.current ? await bankFields.current.collect({ purpose: "pay" }) : { error: "Check the payout bank account." };
            if (!check.payload) {
              setBankField(check.field);
              return setError(check.error ?? "Check the payout bank account.");
            }
            payoutToken = check.payload.token;
            payoutHolder = check.payload.holderName;
          }
          if (!merchant && !terms) return setError("Agree to the payments terms first.");
          const termsDays = Number(form.termsDays);
          if (!Number.isInteger(termsDays) || termsDays < 0 || termsDays > 120) return setError("Payment terms are 0 to 120 days.");
          const email = form.email.trim();
          const statementName = cleanStatementName(form.statementName);
          set({ email, statementName });
          if (!processor.payoutBankInStayblz && !email) {
            setEmailError(EMAIL_REQUIRED);
            return;
          }
          if (email && !EMAIL_OK.test(email)) {
            setEmailError("Enter a valid email address.");
            return;
          }
          setEmailError("");
          if (statementName.length < 2) {
            setErrorField("statementName");
            return setError("Enter a statement name.");
          }
          setBusy(true);
          try {
            await billing.saveSetup({ ...form, email, statementName, termsDays, payoutToken, payoutHolder, acceptTerms: terms || !!merchant, passCardFees: form.passCardFees });
            setNotice(
              merchant
                ? "Saved."
                : processor.payoutBankInStayblz
                  ? "Payments are set up. You can send invoices now."
                  : `Business details saved. Choose Finish setup with ${processor.label} so clients can pay by card or bank.`,
            );
            setChangeBank(false);
            setBank(emptyCard("bank"));
            await setup.reload();
            onSaved();
          } catch (err) {
            const message = err instanceof Error ? err.message : "The settings couldn't be saved.";
            const field = err instanceof ApiError && typeof err.details.field === "string" ? err.details.field : err instanceof ApiError && err.code === "billing_email_required" ? "email" : "";
            setErrorField(field);
            if (field === "email" || /email/i.test(message)) setEmailError(message);
            setError(message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset className="bl-form" disabled={!owner || busy}>
          <legend className="bl-label">Business</legend>
          <div className="bl-row2">
            <label className="bl-field">
              <span>Business or trading name</span>
              <input value={form.legalName} maxLength={120} onChange={(e) => set({ legalName: e.target.value })} />
            </label>
            <label className="bl-field">
              <span>Type</span>
              <select value={form.businessType} onChange={(e) => set({ businessType: e.target.value as "individual" | "company" })}>
                <option value="company">Company or partnership</option>
                <option value="individual">Individual (sole trainer)</option>
              </select>
            </label>
          </div>
          <div className="bl-row2">
            <label className="bl-field">
              <span className="ld-label">
                Email on invoices {processor.payoutBankInStayblz ? <em>Optional</em> : null}
              </span>
              <input
                type="email"
                value={form.email}
                maxLength={254}
                autoComplete="email"
                aria-required={!processor.payoutBankInStayblz || undefined}
                aria-invalid={emailError || errorField === "email" ? true : undefined}
                aria-describedby={emailError ? "sb-email-error" : undefined}
                onChange={(e) => {
                  set({ email: e.target.value });
                  if (emailError) setEmailError("");
                }}
                onBlur={() => {
                  const email = form.email.trim();
                  set({ email });
                  if (!processor.payoutBankInStayblz && !email) setEmailError(EMAIL_REQUIRED);
                  else if (email && !EMAIL_OK.test(email)) setEmailError("Enter a valid email address.");
                  else setEmailError("");
                }}
              />
              {emailError && (
                <small id="sb-email-error" className="bl-error" role="alert">
                  {emailError}
                </small>
              )}
            </label>
            <label className="bl-field">
              <span className="ld-label">Phone on invoices <em>Optional</em></span>
              <input type="tel" value={form.phone} maxLength={40} onChange={(e) => set({ phone: e.target.value })} />
            </label>
          </div>
          <label className="bl-field">
            <span>Name on card statements (up to 22 characters)</span>
            <input
              value={form.statementName}
              maxLength={22}
              aria-invalid={errorField === "statementName" || undefined}
              onChange={(e) => {
                set({ statementName: e.target.value.toUpperCase() });
                setStatementNote("");
              }}
              onBlur={() => {
                const cleaned = cleanStatementName(form.statementName);
                if (cleaned !== form.statementName.trim() || form.statementName !== form.statementName.trim()) {
                  setStatementNote(cleaned.length === 22 ? "Trimmed to 22 characters." : "Trimmed extra spaces.");
                }
                set({ statementName: cleaned });
              }}
            />
            <small className="bl-muted">
              {form.statementName.length}/22
              {statementNote ? ` · ${statementNote}` : ""}
            </small>
          </label>
        </fieldset>
        <fieldset className="bl-form" disabled={!owner || busy}>
          <legend className="bl-label">Invoices</legend>
          <div className="bl-row3">
            <label className="bl-field">
              <span>Number prefix</span>
              <input value={form.invoicePrefix} maxLength={8} onChange={(e) => set({ invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} />
            </label>
            <label className="bl-field">
              <span>Due after (days)</span>
              <input inputMode="numeric" value={form.termsDays} onChange={(e) => set({ termsDays: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
            </label>
            <div className="bl-field">
              <span>Next number</span>
              <strong className="bl-amount">
                {form.invoicePrefix || "XX"}-{String(merchant?.next_number ?? 1).padStart(4, "0")}
              </strong>
            </div>
          </div>
          <label className="bl-check">
            <input type="checkbox" checked={form.acceptCard} onChange={(e) => set({ acceptCard: e.target.checked })} />
            <span>Accept cards</span>
          </label>
          <label className="bl-check">
            <input type="checkbox" checked={form.acceptBank} onChange={(e) => set({ acceptBank: e.target.checked })} />
            <span>Accept bank transfers (ACH): the lowest fee, best for big bills</span>
          </label>
          <label className="bl-check">
            <input type="checkbox" checked={form.passCardFees} onChange={(e) => set({ passCardFees: e.target.checked })} />
            <span>Pass credit-card processing fees to clients. A $10.00 invoice paid by credit card adds a 30-cent fee, capped at 3%. Debit cards and bank payments stay without that fee. Clients see the fee and the total before they pay.</span>
          </label>
          {!paymentsReady(merchant) && (
            <p className="bl-hint">These choices apply after payments are switched on. Until then, clients cannot pay invoices by card or bank.</p>
          )}
          <label className="bl-field">
            <span className="ld-label">Note on every invoice <em>Optional</em></span>
            <textarea value={form.defaultMemo} maxLength={1000} onChange={(e) => set({ defaultMemo: e.target.value })} placeholder="Payment is due within 15 days. Thank you for your business." />
          </label>
        </fieldset>
        {showPreviewMessage && (
          <fieldset className="bl-form" disabled={!canEditPreviewMessage || previewBusy}>
            <legend className="bl-label">Shared invoice links</legend>
            <label className="bl-field">
              <span>Message on shared invoice links</span>
              <input
                value={previewMessage}
                maxLength={80}
                onChange={(e) => setPreviewMessage(e.target.value.replace(/[\r\n]/g, "").slice(0, 80))}
                placeholder="Thank you for your business."
              />
              <small className="bl-muted">{previewMessage.length}/80 · Leave empty to hide the message.</small>
            </label>
            {previewError && <p className="bl-error" role="alert">{previewError}</p>}
            {previewNotice && <p className="bl-ok" role="status">{previewNotice}</p>}
            {canEditPreviewMessage && (
              <div className="bl-actions">
                <button type="button" className="btn btn-quiet" onClick={() => void savePreviewMessage()} disabled={previewBusy}>
                  {previewBusy ? "Saving…" : "Save message"}
                </button>
              </div>
            )}
          </fieldset>
        )}
        <fieldset className="bl-form" disabled={!owner || busy}>
          <legend className="bl-label">Payout bank account</legend>
          {merchant?.payout?.last4 && !changeBank ? (
            <div className="bl-actions">
              <span className="bl-amount">
                {merchant.payout.bankName} •••• {merchant.payout.last4}
              </span>
              <button type="button" className="btn btn-quiet" onClick={() => setChangeBank(true)}>
                Change
              </button>
            </div>
          ) : processor.payoutBankInStayblz ? (
            <CardFields ref={bankFields} value={bank} onChange={setBank} allowCard={false} errorField={bankField} disabled={!owner || busy} />
          ) : (
            <p className="bl-muted">
              {!merchant
                ? `The payout bank is added in ${processor.label}'s own setup after you choose Set up payments. Stayblz never sees the account number.`
                : merchant.status !== "active" || merchant.charges_enabled === false
                  ? `The payout bank is added in ${processor.label}'s own setup. Use Finish setup with ${processor.label} above. Stayblz never sees the account number.`
                  : `The payout bank is held by ${processor.label}. Stayblz never sees the account number.`}
            </p>
          )}
        </fieldset>
        <FeeSchedule fees={overview.data?.settings?.fees} />
        {!merchant && owner && (
          <label className="bl-check">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>
              I'm allowed to take payments for this stable, and I agree to Stayblz's fees on payments made through Stayblz and to the <Link to="/legal">Terms of Service</Link>.
            </span>
          </label>
        )}
        <p className="bl-hint">
          {processor.payoutBankInStayblz
            ? "When live payments are connected, the payment processor will also ask the owner to confirm identity and business details before money can be paid out."
            : `${processor.label} asks the owner to confirm identity and business details before clients can pay by card or bank. A new owner always does this again.`}
        </p>
        <p className="bl-hint">{SETUP_TIMING_NOTE}</p>
        {error && <p className="bl-error" role="alert">{error}</p>}
        {owner && (
          <div className="bl-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : needsNewSetup ? "Save and redo setup" : merchant ? "Save settings" : "Set up payments"}
            </button>
          </div>
        )}
      </form>
      <div className="bl-actions bl-export">
        <span className="bl-muted">For your accountant or QuickBooks:</span>
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("payments")}>
          Payments (CSV)
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportXlsx("payments")}>
          Payments (Excel)
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("invoices")}>
          Invoices (CSV)
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportXlsx("invoices")}>
          Invoices (Excel)
        </button>
      </div>
    </section>
  );
}
