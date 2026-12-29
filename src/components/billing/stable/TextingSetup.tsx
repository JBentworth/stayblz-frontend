import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStableBilling } from "./stableBillingApi";
import { useLoad } from "../useLoad";
import { usePaidFeature } from "../PaidFeature";
import { safeReturnTo } from "../PaidFeature";
import "./texting-setup.css";

/** Turn on this barn's own texting number. The invoice draft stays where it was. */
export default function TextingSetup() {
  const billing = useStableBilling();
  const texting = usePaidFeature("sms");
  const number = useLoad(() => billing.smsNumber(), [billing]);
  const [params] = useSearchParams();
  const back = safeReturnTo(params.get("returnTo")) ?? "/workspace/billing/invoices/new";
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const price = texting.feature?.priceSummary ?? "Stayblz Texting — $0.05 per text segment";

  async function turnOn() {
    if (busy || !checked) return;
    setBusy(true);
    setError("");
    try {
      if (!(await texting.ensure())) {
        setBusy(false);
        return;
      }
      const saved = await billing.provisionSmsNumber();
      setNote(
        saved.campaignStatus === "failed"
          ? `Texting is on from ${saved.from}. The number could not be added to the 10DLC campaign yet: ${saved.campaignError ?? "try again later"}.`
          : `Texting is on from ${saved.from}.`,
      );
      await number.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Texting could not be turned on.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bl-card gx-glass txt-setup" aria-labelledby="txt-setup-h">
      <h2 id="txt-setup-h">Barn texting</h2>
      <p className="bl-muted">Each barn sends from its own number. Stayblz reuses a number it already owns before buying one. There is no monthly texting fee.</p>
      <p className="txt-price">{price}</p>
      {number.data?.from ? (
        <p role="status">This barn texts from {number.data.from}.</p>
      ) : (
        <>
          {!texting.hasPaymentMethod && (
            <p className="bl-error" role="alert">
              Add a card or bank account before turning on texting. <Link to={`/billing/methods?returnTo=${encodeURIComponent("/workspace/billing/texting")}&feature=sms`}>Add a payment method</Link>
            </p>
          )}
          <button type="button" className="txt-check" role="checkbox" aria-checked={checked} onClick={() => setChecked((on) => !on)}>
            <span className="txt-box" aria-hidden="true" />
            <span>I approve {price}. Stayblz bills each text segment to the payment method on file.</span>
          </button>
          <button type="button" className="txt-go" disabled={busy || !checked || !texting.hasPaymentMethod} onClick={() => void turnOn()}>
            {busy ? "Setting up…" : "Turn on texting"}
          </button>
        </>
      )}
      {note && <p role="status">{note}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
      <p><Link to={back}>Back to the invoice</Link></p>
    </section>
  );
}
