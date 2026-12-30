import { money } from "./format";
import type { PricingQuote } from "./types";
import WaveLadder from "./WaveLadder";
import { BOOK_SIZE_OPTIONS, bookSizeFromMares, clampMaresBred, waveFeesFromConfig, type WaveFeeConfig } from "./wavePricing";
import type { ChallengeConfig } from "./types";

export default function MaresBredCalculator({
  maresBred,
  quote,
  filled,
  config,
  onChange,
  priceError,
  onRetryPrice,
}: {
  maresBred: number;
  quote: PricingQuote | null;
  filled: number;
  config: ChallengeConfig | null;
  onChange: (mares: number) => void;
  priceError?: string;
  onRetryPrice?: () => void;
}) {
  const book = bookSizeFromMares(maresBred);
  const fees: WaveFeeConfig = waveFeesFromConfig(config);
  return (
    <section className="sq-book-calc" aria-label="Mares-bred book-size fee calculator">
      <h3>Mares Bred Per Year</h3>
      <p className="sq-wave-early">
        {quote?.earlyFoundingSlotsLeft ?? 0} Early Founding {money(fees.earlyFoundingFee)} slots left
      </p>
      <WaveLadder filled={filled} fees={fees} />
      <div className="sq-choice-row" role="group" aria-label="Book size">
        {BOOK_SIZE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`sq-choice${book === option.id ? " is-on" : ""}`}
            onClick={() => onChange(option.sampleMares)}
          >
            {option.label}: {option.range} ({option.id === "small" ? "0.6×" : option.id === "mid" ? "1.0×" : "1.4×"})
          </button>
        ))}
      </div>
      <label>
        Mares bred per year
        <input
          type="number"
          min={1}
          max={999}
          value={maresBred}
          onChange={(event) => onChange(clampMaresBred(Number(event.target.value)))}
          aria-label="Mares bred per year"
        />
      </label>
      {priceError ? (
        <div className="sq-error" role="alert">
          <p>{priceError}</p>
          {onRetryPrice ? (
            <button type="button" onClick={onRetryPrice}>
              Try again
            </button>
          ) : null}
        </div>
      ) : quote && quote.amount > 0 ? (
        <div className="sq-quote-box">
          <p>
            Live quote {money(quote.amount)} · {quote.waveLabel} · slot #{quote.slotNumber}
          </p>
          <p className="sq-pool-sub">
            Base {money(quote.baseFee)} × {quote.bookMultiplier.toFixed(1)} book-size multiplier
          </p>
          {quote.foundingRenewalLock ? (
            <p className="sq-wave-save">
              Founding Renewal Lock · locked renewal {money(quote.lockedRenewalFee)} · Save {money(quote.renewalSavings)}/yr vs Open Wave —
              transferable program slot
            </p>
          ) : (
            <p className="sq-pool-sub">Enrollment stays open past 50. This is a transferable stallion program slot.</p>
          )}
        </div>
      ) : (
        <p className="sq-pool-sub">Calculating the live stallion-slot quote…</p>
      )}
    </section>
  );
}
