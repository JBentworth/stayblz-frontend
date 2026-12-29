import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStableBilling } from "./stableBillingApi";
import { useLoad } from "../useLoad";
import { usePaidFeature } from "../PaidFeature";
import { safeReturnTo } from "../PaidFeature";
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

/** Barn texting registration, Stayblz price, and carrier status. */
export default function TextingSetup() {
  const billing = useStableBilling();
  const texting = usePaidFeature("sms");
  const registration = useLoad(() => billing.smsRegistration(), [billing]);
  const number = useLoad(() => billing.smsNumber(), [billing]);
  const [params] = useSearchParams();
  const back = safeReturnTo(params.get("returnTo")) ?? "/workspace/billing/invoices/new";
  const [form, setForm] = useState(empty);
  const [sole, setSole] = useState(false);
  const [checked, setChecked] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const price = texting.feature?.priceSummary ?? "Stayblz Texting — $29.00 setup, $9.00 per month per barn, $0.05 per text segment";
  const row = registration.data?.registration;
  const status = row?.status ?? "draft";

  function field(name: keyof typeof empty, label: string) {
    return (
      <label className="txt-field">
        <span>{label}</span>
        <input value={form[name]} onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))} />
      </label>
    );
  }

  async function submit() {
    if (busy || !checked) return;
    setBusy(true);
    setError("");
    try {
      if (!(await texting.ensure())) {
        setBusy(false);
        return;
      }
      await billing.saveSmsRegistration({ ...form, entityType: sole ? "SOLE_PROPRIETOR" : form.entityType });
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
      {status === "live" || status === "campaign_pending" || status === "brand_pending" || status === "number_pending" || status === "otp_required" ? null : (
        <>
          <button type="button" className="txt-check" role="checkbox" aria-checked={sole} onClick={() => setSole((on) => !on)}>
            <span className="txt-box" aria-hidden="true" />
            <span>This barn is a sole proprietor without an EIN</span>
          </button>
          {field("legalName", "Legal business name")}
          {field("displayName", "Name clients know")}
          {!sole && field("ein", row?.einLast4 ? `EIN ending ${row.einLast4}` : "EIN")}
          {field("firstName", "Contact first name")}
          {field("lastName", "Contact last name")}
          {field("email", "Contact email")}
          {field("phone", "Business phone")}
          {field("mobilePhone", "Mobile phone")}
          {field("street", "Street")}
          {field("city", "City")}
          {field("state", "State")}
          {field("postalCode", "ZIP")}
          {field("website", "Website")}
          {!texting.hasPaymentMethod && (
            <p className="txt-status">
              Add a card or bank account before turning on texting. <Link to={`/billing/methods?returnTo=${encodeURIComponent("/workspace/billing/texting")}&feature=sms`}>Add a payment method</Link>
            </p>
          )}
          <button type="button" className="txt-check" role="checkbox" aria-checked={checked} onClick={() => setChecked((on) => !on)}>
            <span className="txt-box" aria-hidden="true" />
            <span>I approve {price}. The setup fee is charged before registration is submitted. Monthly billing starts when texting goes live.</span>
          </button>
          <button type="button" className="txt-go" disabled={busy || !checked || !texting.hasPaymentMethod} onClick={() => void submit()}>
            {busy ? "Submitting…" : status === "campaign_rejected" || status === "brand_rejected" ? "Fix and resubmit" : "Submit registration"}
          </button>
        </>
      )}
      {status === "otp_required" && (
        <>
          <label className="txt-field"><span>Verification code</span><input value={pin} onChange={(event) => setPin(event.target.value)} /></label>
          <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.verifySmsOtp(pin).then(() => registration.reload())}>Verify</button>
        </>
      )}
      {(status === "live" || status === "past_due") && (
        <button type="button" className="txt-go" disabled={busy} onClick={() => void billing.cancelSmsRegistration().then(() => registration.reload())}>Cancel texting</button>
      )}
      {error && <p className="txt-status" role="alert">{error}</p>}
      <p><Link to={back}>Back to the invoice</Link></p>
    </section>
  );
}

function statusLabel(status: string, reason?: string | null, from?: string | null) {
  if (status === "live") return from ? `Texting is on from ${from}.` : "Texting is on.";
  if (status === "past_due") return "The monthly texting payment did not go through. Sending is paused until it is paid.";
  if (status === "campaign_rejected" || status === "brand_rejected") return reason || "The registration was rejected. Update the details and submit again.";
  if (status === "otp_required") return "Enter the verification code sent to the mobile phone.";
  if (status === "campaign_pending" || status === "brand_pending" || status === "number_pending" || status === "approved") return "Registration is with the carriers. A number is assigned after approval.";
  if (status === "cancelled") return "Texting is cancelled. Monthly billing has stopped.";
  return "Save the barn details and approve the Stayblz price to start registration.";
}
