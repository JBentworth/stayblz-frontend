import { money } from "./format";
import { foundingStallionSlots, foundingWaveCopy, stallionsAreUncapped } from "./foundingSlots";
import WaveLadder from "./WaveLadder";
import type { ChallengeActivityEvent, ChallengeConfig, SlotScarcity } from "./types";
import {
  earlyFoundingSlotsLeft,
  foundingFillPct,
  foundingSlotsClaimed,
  quoteStallionFee,
  waveFeesFromConfig,
  waveLabel,
  waveRangeLabel,
} from "./wavePricing";

export default function SlotWaveCard({
  slots,
  config,
  recent,
}: {
  slots: SlotScarcity | null;
  config: ChallengeConfig | null;
  recent: ChallengeActivityEvent[];
}) {
  const filled = slots?.filled ?? 0;
  const fees = waveFeesFromConfig(config);
  const quote = quoteStallionFee(filled, 40, fees);
  const foundingMax = foundingStallionSlots(config, slots);
  const claimed = foundingSlotsClaimed(filled, foundingMax);
  const uncapped = stallionsAreUncapped(config, slots);
  const earlyLeft = earlyFoundingSlotsLeft(filled);
  const transfers = recent.filter((event) => event.kind === "slot_transfer" || event.kind === "stallion_enrollment").slice(0, 3);

  return (
    <section className="sq-wave-card" aria-label="Slot Wave and Renewal-Savings">
      <p className="sq-pool-label">Slot Wave & Renewal-Savings</p>
      <p className="sq-wave-claimed">
        Founding {foundingMax} Wave ({claimed} / {foundingMax} Founding Slots Claimed)
      </p>
      <p className="sq-pool-sub">{foundingWaveCopy(claimed, foundingMax, filled, uncapped)}</p>
      <p className="sq-wave-early" aria-live="polite">
        {earlyLeft} Early Founding {money(fees.earlyFoundingFee)} {earlyLeft === 1 ? "slot" : "slots"} left
      </p>
      <div className="sq-gap sq-slot-bar" aria-label={`Founding ${foundingMax} Wave ${claimed} / ${foundingMax} Founding Slots Claimed`}>
        <span className="sq-gap-bar" style={{ width: `${foundingFillPct(filled, foundingMax)}%` }} />
      </div>
      <WaveLadder filled={filled} fees={fees} />
      <p className="sq-wave-price">
        Current wave entry {money(quote.amount)}
        <span>
          {waveLabel(quote.wave)} {waveRangeLabel(quote.wave)}
          {quote.wave === "open" ? " · uncapped" : ""}
        </span>
      </p>
      {quote.foundingRenewalLock ? (
        <p className="sq-wave-save">
          Save {money(quote.renewalSavings)}/yr vs Open Wave — transferable program slot
        </p>
      ) : (
        <p className="sq-pool-sub">Enrollment stays open. This wave does not close the stallion book.</p>
      )}
      <div className="sq-wave-recent">
        <p className="sq-pool-label">Recent slot activity</p>
        {transfers.length ? (
          <ul>
            {transfers.map((event) => (
              <li key={event.id}>{event.message}</li>
            ))}
          </ul>
        ) : (
          <p className="sq-pool-sub">No recent slot transfers or enrollments yet.</p>
        )}
      </div>
    </section>
  );
}
