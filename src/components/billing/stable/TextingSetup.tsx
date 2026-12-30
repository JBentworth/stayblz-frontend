import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStableBilling } from "./stableBillingApi";
import { useLoad } from "../useLoad";
import { usePaidFeature } from "../PaidFeature";
import { safeReturnTo } from "../PaidFeature";
import GlassSelect from "../../stallions/GlassSelect";
import "./texting-setup.css";

const empty = {
  entityType: "PRIVATE_PROFIT",
  legalName: "",
  displayName: "",
  ein: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  mobilePhone: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  website: "",
};

const STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA",
  "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR",
  "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
];

type Form = typeof empty;

/** Barn texting registration, Stayblz price, and carrier status. */
export default function TextingSetup() {
  const billing = useStableBilling();
  const texting = usePaidFeature("sms");
  const registration = useLoad(() => billing.smsRegistration(), [billing]);
  const overview = useLoad(() => billing.overview(), [billing]);
  const setup = useLoad(() => billing.setup(), [billing]);
  const number = useLoad(() => billing.smsNumber(), [billing]);
  const [params] = useSearchParams();
  const back = safeReturnTo(params.get("returnTo")) ?? "/workspace/billing/invoices/new";
  const [form, setForm] = useState<Form>(empty);
  const [sole, setSole] = useState(false);
  const [checked, setChecked] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const price = texting.feature?.priceSummary ?? "Stayblz Texting — $29.00 setup, $9.00 per month per barn, $0.05 per text segment";
  const row = registration.data?.registration;
  const status = row?.status ?? "draft";
  const editing = !["live", "campaign_pending", "brand_pending", "number_pending", "otp_required", "past_due", "setup_processing"].includes(status);

  useEffect(() => {
    if (!row && !overview.data) return;
    setForm((current) => ({
      ...current,
      legalName: current.legalName || row?.legalName || setup.data?.suggested?.legalName || overview.data?.stableName || "",
      displayName: current.displayName || row?.displayName || overview.data?.stableName || "",
      email: current.email || row?.email || "",
      phone: current.phone || row?.phone || "",
      mobilePhone: current.mobilePhone || row?.mobilePhone || row?.phone || "",
      street: current.street || row?.street || "",
      city: current.city || row?.city || "",
      state: current.state || row?.state || "",
      postalCode: current.postalCode || row?.postalCode || "",
      website: current.website || row?.website || "",
      firstName: current.firstName || row?.firstName || "",
      lastName: current.lastName || row?.lastName || "",
    }));
    if (row?.entityType === "SOLE_PROPRIETOR") setSole(true);
  }, [row, overview.data, setup.data]);

  function problem(name: keyof Form) {
    const value = form[name].trim();
    if (name === "ein") return sole || /^\d{9}$/.test(value.replace(/\D/g, "")) || !!row?.einLast4 ? "" : "Enter the 9-digit EIN.";
    if (name === "email") return value.includes("@") ? "" : "Enter an email.";
    if (name === "state") return STATES.includes(value.toUpperCase()) ? "" : "Choose a US state.";
    if (name === "postalCode") return /^\d{5}(-\d{4})?$/.test(value) ? "" : "Enter a ZIP code.";
    if (name === "website") return "";
    if (name === "entityType") return "";
    if (name === "mobilePhone") return !sole || value ? "" : "Required.";
    return value ? "" : "Required.";
  }

  function field(name: keyof Form, label: string) {
    const message = touched ? problem(name) : "";
    return (
      <label className="txt-field">
        <span>{label}</span>
        <input value={form[name]} onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))} />
        {message && <small className="txt-invalid">{message}</small>}
      </label>
    );
  }

  async function submit() {
    setTouched(true);
    const names: (keyof Form)[] = ["legalName", "displayName", "firstName", "lastName", "email", "phone", "street", "city", "state", "postalCode"];
    if (!sole) names.push("ein");
    if (sole) names.push("mobilePhone");
    if (names.some((name) => problem(name)) || busy || !checked) return;
    setBusy(true);
    setError("");
    try {
      if (!(await texting.ensure())) {
        setBusy(false);
        return;
      }
      await billing.saveSmsRegistration({ ...form, entityType: sole ? "SOLE_PROPRIETOR" : form.entityType, mobilePhone: sole ? form.mobilePhone : form.phone });
      await billing.submitSmsRegistration();
      await registration.reload();
      await number.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Texting registration could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bl-card gx-glass txt-setup" aria-labelledby="txt-setup-h">
      <h2 id="txt-setup-h">Barn texting</h2>
      <p className="bl-muted">Each barn registers its own business and sends from its own number. Clients agree before any text is sent.</p>
      <p className="txt-price">{price}</p>
      <p className="txt-status" role="status">{statusLabel(status, row?.rejectionReason, number.data?.from)}</p>
      {editing && (
        <>
          <button type="button" className="txt-check" role="checkbox" aria-checked={sole} onClick={() => setSole((on) => !on)}>
            <span className="txt-box" aria-hidden="true" />
            <span>This barn is a sole proprietor without an EIN</span>
          </button>
          <div className="txt-grid">
            {field("legalName", "Legal business name")}
            {field("displayName", "Name clients know")}
            {!sole && field("ein", row?.einLast4 ? `EIN ending ${row.einLast4}` : "EIN")}
            {field("firstName", "Contact first name")}
            {field("lastName", "Contact last name")}
            {field("email", "Contact email")}
            {field("phone", "Business phone")}
            {sole && field("mobilePhone", "Mobile phone for the verification code")}
            {field("street", "Street")}
            {field("city", "City")}
            <div className="txt-field">
              <GlassSelect
                portal
                label="State"
                value={form.state}
                onChange={(value) => setForm((current) => ({ ...current, state: value }))}
                options={[{ value: "", label: "Choose a state" }, ...STATES.map((code) => ({ value: code, label: code }))]}
              />
              {touched && problem("state") && <small className="txt-invalid">{problem("state")}</small>}
            </div>
            {field("postalCode", "ZIP")}
            {field("website", "Website, if the barn has one")}
          </div>
          {!texting.hasPaymentMethod && (
            <p className="txt-status">
              Add a card or bank account before turning on texting. <Link to={`/billing/methods?returnTo=${encodeURIComponent("/workspace/billing/texting")}&feature=sms`}>Add a payment method</Link>
            </p>
          )}
          <button type="button" className="txt-check" role="checkbox" aria-checked={checked} onClick={() => setChecked((on) => !on)}>
            <span className="txt-box" aria-hidden="true" />
            <span>I approve the Stayblz Texting price above. The setup fee is charged before registration is submitted. Monthly billing starts when texting goes live.</span>
          </button>
          <button type="button" className="txt-go" disabled={busy || !checked || !texting.hasPaymentMethod} onClick={() => void submit()}>
            {busy ? "Submitting…" : status === "campaign_rejected" || status === "brand_rejected" || status === "cancelled" ? "Fix and resubmit" : "Submit registration"}
          </button>
        </>
      )}
      {status === "otp_required" && (
        <>
          <label className="txt-field"><span>Verification code</span><input value={pin} onChange={(event) => setPin(event.target.value)} /></label>
          <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.verifySmsOtp(pin).then(() => registration.reload())}>Verify</button>
          <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.resendSmsOtp().then(() => registration.reload())}>Resend code</button>
        </>
      )}
      {status === "past_due" && (
        <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.retrySmsBilling().then(() => registration.reload()).catch((reason) => setError(reason instanceof Error ? reason.message : "The monthly texting payment could not be retried."))}>Retry monthly payment</button>
      )}
      {(status === "live" || status === "past_due") && (
        <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.cancelSmsRegistration().then(() => { setChecked(false); void texting.retry(); return registration.reload(); })}>Cancel texting</button>
      )}
      {error && <p className="txt-status" role="alert">{error}</p>}
      <p><Link to={back}>Back to the invoice</Link></p>
    </section>
  );
}

function statusLabel(status: string, reason?: string | null, from?: string | null) {
  if (status === "live") return from ? `Texting is on from ${from}.` : "Texting is on.";
  if (status === "setup_failed") return "The setup payment did not go through. Submit again after the bank payment is fixed.";
  if (status === "past_due") return "The monthly texting payment did not go through. Sending is paused until it is paid. You can retry after paying the invoice or updating the card.";
  if (status === "setup_processing") return "The setup payment is clearing. Registration continues after the bank payment settles.";
  if (status === "campaign_failed" || status === "number_failed") return reason || "Texting setup did not finish. Stayblz will retry, or you can refresh this page.";
  if (status === "campaign_rejected" || status === "brand_rejected") return reason || "The registration was rejected. Update the details and submit again.";
  if (status === "otp_required") return "Enter the verification code sent to the mobile phone.";
  if (status === "campaign_pending" || status === "brand_pending" || status === "number_pending" || status === "approved") return "Registration is with the carriers. A number is assigned after approval.";
  if (status === "cancelled") return "Texting is cancelled. Monthly billing has stopped.";
  return "Enter the barn details and approve the Stayblz price.";
}
