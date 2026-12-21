import type { ReactNode } from "react";
import type { Overview } from "./billingApi";

/** Why someone can't pay or buy right now, in plain words. The API refuses it too; this says so before they try. */
export function PaymentsPaused({ children }: { children?: ReactNode }) {
  return (
    <div className="bl-card-note" role="status">
      <strong>Card and bank payments are paused for a short time</strong>
      <p className="bl-muted">{children ?? "Nothing is charged in the meantime, and the plans you have keep working. Please try again later."}</p>
    </div>
  );
}

export function BuyingBlocked() {
  return (
    <div className="bl-card-note" role="status">
      <strong>You can't buy from Stayblz right now</strong>
      <p className="bl-muted">
        One of your payments to Stayblz was disputed with the bank or card company. Contact Stayblz support and we'll help. You can still pay your stable's bills.
      </p>
    </div>
  );
}

/** The notice that applies to buying a plan or a featured spot (null = buying is open). */
export function buyingNotice(o: Pick<Overview, "buyingBlocked" | "paymentsPaused"> | null | undefined): ReactNode {
  if (o?.buyingBlocked) return <BuyingBlocked />;
  if (o?.paymentsPaused) return <PaymentsPaused />;
  return null;
}
