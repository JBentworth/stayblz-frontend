import { takesBanks, useProcessor, useProcessorSettled } from "./processor/processor";

/** The plain "this is test mode" line every money screen shows while no real money moves (hidden once live). */
export default function TestModeNotice({ compact = false }: { compact?: boolean }) {
  const processor = useProcessor();
  const settled = useProcessorSettled();
  if (!settled || processor.live) return null;
  const stayblzCards = processor.provider === "test";
  return (
    <p className={`bl-testmode${compact ? " is-compact" : ""}`} role="note">
      <span className="bl-testmode-tag">Test mode</span>
      {compact
        ? `No real money moves. Use a ${stayblzCards ? "Stayblz " : ""}test card.`
        : stayblzCards
          ? "Stayblz Billing is in test mode: only Stayblz test cards and bank accounts work, and no real money is charged or paid out."
          : `Stayblz Billing is in test mode with ${processor.label}: only its test cards ${takesBanks(processor) ? "and bank accounts " : ""}work, and no real money is charged or paid out.`}
    </p>
  );
}
