import { Link } from "react-router-dom";
import AccountHeader from "./AccountNav";

/** One payment-methods page lives under Billing. This account tab points there. */
export default function AccountPayment() {
  return (
    <div className="as-page">
      <AccountHeader title="Payment methods" intro="Cards, Apple Pay, Google Pay, Link, and bank accounts are saved in one place." />
      <p>
        <Link className="btn btn-primary" to="/billing/methods">
          Open payment methods
        </Link>
      </p>
    </div>
  );
}
