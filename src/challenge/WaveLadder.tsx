import { money } from "./format";
import { WAVE_LADDER, waveForFilledCount, type SlotWaveId, type WaveFeeConfig } from "./wavePricing";

export default function WaveLadder({
  filled,
  fees,
}: {
  filled: number;
  fees: WaveFeeConfig;
}) {
  const current: SlotWaveId = waveForFilledCount(filled);
  return (
    <ol className="sq-wave-ladder" aria-label="Stallion slot wave pricing ladder">
      {WAVE_LADDER.map((step) => (
        <li key={step.id} className={`sq-wave-step${step.id === current ? " is-on" : ""}`}>
          <span className="sq-wave-step-label">{step.label}</span>
          <span className="sq-wave-step-range">{step.range}</span>
          <strong>{money(fees[step.feeKey])}</strong>
          <span className="sq-wave-step-note">
            {step.lockedRenewal ? "locked renewal" : step.uncapped ? "uncapped" : "base"}
          </span>
        </li>
      ))}
    </ol>
  );
}
