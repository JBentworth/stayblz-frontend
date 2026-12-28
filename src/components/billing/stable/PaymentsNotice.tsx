import { Link } from "react-router-dom";
import { useProcessor } from "../processor/processor";
import { paymentsReady, type Merchant } from "./stableBillingApi";

/** Honest warning when a barn cannot take card or bank invoice payments yet. */
export default function PaymentsNotice({
  merchant,
  role,
  known = true,
  showAction = true,
}: {
  merchant: Merchant | null | undefined;
  role?: string;
  /** false while the setup/overview read is still in flight or failed. */
  known?: boolean;
  /** Settings already has the matching setup control, so the notice can stay copy-only there. */
  showAction?: boolean;
}) {
  const processor = useProcessor();
  if (!known || paymentsReady(merchant)) return null;
  const started = !!merchant;
  const owner = role !== "manager";
  const action = started ? `Finish setup with ${processor.label}` : "Set up payments";
  return (
    <div className="bl-card-note" role="status">
      <strong>Clients can't pay online yet</strong>
      <p className="bl-muted">
        {started
          ? `${processor.label} still needs the owner to finish setup before clients can pay by card or bank. You can still send invoices and record cash or cheques.`
          : "This barn hasn't set up payments yet. You can still send invoices and record cash or cheques. Clients won't be able to pay by card or bank until payments are set up."}
      </p>
      {owner && showAction ? (
        <div className="bl-actions">
          <Link className="btn btn-quiet" to="/workspace/billing/settings">
            {action}
          </Link>
        </div>
      ) : !owner ? (
        <p className="bl-muted">Ask the stable's owner to set up payments.</p>
      ) : null}
    </div>
  );
}
