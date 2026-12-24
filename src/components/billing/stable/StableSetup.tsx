import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import CardFields, { emptyCard, type FieldsHandle } from "../CardFields";
import TestModeNotice from "../TestModeNotice";
import { ApiError } from "../../../api";
import { rememberProcessor, useProcessor } from "../processor/processor";
import { useLoad } from "../useLoad";
import PaymentsNotice from "./PaymentsNotice";
import { paymentsReady, useStableBilling } from "./stableBillingApi";

/**
 * Payments setup for the stable (owner only): who the money goes to, how invoices look, the payout bank.
 * With a real processor the owner also finishes the processor's own setup (identity, payout bank) on its pages:
 * "Finish setup" → the processor → back here; the processor then switches card/bank payments on.
 */
export default function StableSetup({ role, onSaved }: { role: string; onSaved: () => void }) {
  const billing = useStableBilling();
  const setup = useLoad(() => billing.setup(), [billing]);
  const [form, setForm] = useState<null | { legalName: string; businessType: "individual" | "company"; email: string; phone: string; statementName: string; invoicePrefix: string; termsDays: string; defaultMemo: string; acceptCard: boolean; acceptBank: boolean }>(null);
  const [bank, setBank] = useState(emptyCard("bank"));
  const [changeBank, setChangeBank] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bankField, setBankField] = useState<string>();
  const [errorField, setErrorField] = useState("");
  const [notice, setNotice] = useState("");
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
      statementName: m?.statement_name ?? s.statementName,
      invoicePrefix: m?.invoice_prefix ?? s.invoicePrefix,
      termsDays: String(m?.terms_days ?? 15),
      defaultMemo: m?.default_memo ?? "",
      acceptCard: m?.accept_card ?? true,
      acceptBank: m?.accept_bank ?? true,
    });
    setChangeBank(!m?.payout?.last4);
  }, [setup.data, form]);

  if (setup.error && !setup.data) return <p className="bl-error" role="alert">{setup.error}</p>;
  if (!setup.data || !form) return <p className="bl-muted" role="status">Loading…</p>;
  const merchant = setup.data.merchant;
  const needsNewSetup = setup.data.needsNewSetup === true;
  const set = (patch: Partial<NonNullable<typeof form>>) => setForm((f) => (f ? { ...f, ...patch } : f));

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
            You can still send invoices and record cash and cheques.
          </p>
        </div>
      )}
      {!merchant && <PaymentsNotice merchant={null} role={role} showAction={false} />}
      {!needsNewSetup && merchant && (merchant.status !== "active" || merchant.charges_enabled === false) && (
        <div className="bl-card-note" role="status">
          <strong>{merchant.status === "pending" ? "Card and bank payments aren't switched on yet" : "Card and bank payments are paused"}</strong>
          <p className="bl-muted">
            {processor.label} needs {merchant.requirements?.length ? "a few more details" : "you to finish its setup"} before clients can pay by card or bank.
            You can still send invoices and record cash and cheques.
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
          const statementName = form.statementName.trim();
          if (statementName.length < 2) {
            setErrorField("statementName");
            return setError("Enter a statement name.");
          }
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
          if (!processor.payoutBankInStayblz && !form.email.trim()) return setError(`${processor.label} needs an email address to set up this stable's payments account.`);
          if (!merchant && !terms) return setError("Agree to the payments terms first.");
          const termsDays = Number(form.termsDays);
          if (!Number.isInteger(termsDays) || termsDays < 0 || termsDays > 120) return setError("Payment terms are 0 to 120 days.");
          setBusy(true);
          try {
            await billing.saveSetup({ ...form, statementName, termsDays, payoutToken, payoutHolder, acceptTerms: terms || !!merchant });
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
            const field = err instanceof ApiError && typeof err.details.field === "string" ? err.details.field : err instanceof ApiError && err.code === "billing_email_required" ? "email" : "";
            setErrorField(field);
            setError(err instanceof Error ? err.message : "The settings couldn't be saved.");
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
                Email on invoices {processor.payoutBankInStayblz ? <em>Optional</em> : <em>Needed for {processor.label}</em>}
              </span>
              <input type="email" value={form.email} maxLength={254} required={!processor.payoutBankInStayblz} aria-invalid={errorField === "email" || undefined} onChange={(e) => set({ email: e.target.value })} />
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
              onChange={(e) => set({ statementName: e.target.value.toUpperCase() })}
              onBlur={() => set({ statementName: form.statementName.trim() })}
            />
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
          {!paymentsReady(merchant) && (
            <p className="bl-hint">These choices apply after payments are switched on. Until then, clients cannot pay invoices by card or bank.</p>
          )}
          <label className="bl-field">
            <span className="ld-label">Note on every invoice <em>Optional</em></span>
            <textarea value={form.defaultMemo} maxLength={1000} onChange={(e) => set({ defaultMemo: e.target.value })} placeholder="Payment is due within 15 days. Thank you for your business." />
          </label>
        </fieldset>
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
        {!merchant && owner && (
          <label className="bl-check">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>
              I'm allowed to take payments for this stable, and I agree to Stayblz's fees on payments made through Stayblz and to the <Link to="/legal">Terms of Use</Link>.
            </span>
          </label>
        )}
        <p className="bl-hint">
          {processor.payoutBankInStayblz
            ? "When live payments are connected, the payment processor will also ask the owner to confirm identity and business details before money can be paid out."
            : `${processor.label} asks the owner to confirm identity and business details before clients can pay by card or bank. A new owner always does this again.`}
        </p>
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
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("invoices")}>
          Invoices (CSV)
        </button>
      </div>
    </section>
  );
}
