import {
  STALLION_PRICING_DISCLAIMER,
  STALLION_PRICING_DISCLAIMER_COMPACT,
} from "./stallionPricingDisclaimerRules";

type Variant = "full" | "banner" | "compact";

/**
 * Shared stud-fee notice. Full copy sits on the directory, stallion fee card, and breeding inquiry.
 * Compact copy is the muted card caption under a priced fee.
 */
export default function StallionPricingDisclaimer({
  variant = "full",
  className = "",
}: {
  variant?: Variant;
  className?: string;
}) {
  const extra = className ? ` ${className}` : "";
  if (variant === "compact") {
    return <span className={`st-pricing-hint${extra}`}>{STALLION_PRICING_DISCLAIMER_COMPACT}</span>;
  }
  return (
    <p className={`st-pricing-disclaimer${variant === "banner" ? " is-banner" : ""}${extra}`} role="note">
      {STALLION_PRICING_DISCLAIMER}
    </p>
  );
}
