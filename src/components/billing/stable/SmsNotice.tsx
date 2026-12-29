import { Link } from "react-router-dom";
import { ApiError } from "../../../api";
import { money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useFeatures } from "../../../features/flags";
import { useStableBilling } from "./stableBillingApi";

export function smsBlock(error: unknown) {
  return error instanceof ApiError && error.code === "PAYMENT_METHOD_REQUIRED";
}

export function smsNeedsNumber(error: unknown) {
  return error instanceof ApiError && error.code === "SMS_NUMBER_REQUIRED";
}

/** Stayblz messaging usage. Hidden unless the sms flag is on. */
export default function SmsNotice() {
  const flags = useFeatures();
  const billing = useStableBilling();
  const usage = useLoad(() => (flags.sms ? billing.smsUsage() : Promise.resolve(null)), [billing, flags.sms]);
  if (!flags.sms) return null;
  if (usage.data && !usage.data.from) {
    return (
      <p className="bl-hint sms-note">
        This barn has no texting number yet. <Link to="/workspace/billing/texting">Turn on texting</Link>
      </p>
    );
  }
  const price = ((usage.data?.priceCentsPerSegment ?? 5) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const month = usage.data?.month;
  return (
    <p className="bl-hint sms-note">
      {usage.data?.from ? `Texting from ${usage.data.from}. ` : ""}
      {price} per text segment — billed to your payment method on file.
      {month ? ` This month: ${month.messages} ${month.messages === 1 ? "text" : "texts"}, ${money(month.billedCents)}.` : ""}
    </p>
  );
}

export function SmsPayLink({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="bl-error" role="alert">
      Add a card or bank account on file before sending a text. <Link to="/billing/methods">Add a payment method</Link>
    </p>
  );
}
