import { settleEarliestDate, settleLatestDate, type FoalingStay } from "./foalingBillingRules";

export default function FoalingPaidThroughFields({
  stay,
  today,
  value,
  picks,
  onChange,
}: {
  stay: Pick<FoalingStay, "arrivedOn" | "settleFloor">;
  today: string;
  value: string;
  picks: Array<{ id: string; label: string; date: string }>;
  onChange: (day: string) => void;
}) {
  const earliest = settleEarliestDate(stay);
  const latest = settleLatestDate(today);
  return (
    <>
      <div className="fb-rates" role="group" aria-label="Paid-through quick picks">
        {picks.map((pick) => (
          <button
            key={pick.id}
            type="button"
            className={`rp-chip${value === pick.date ? " is-on" : ""}`}
            onClick={() => onChange(pick.date)}
          >
            {pick.label}
          </button>
        ))}
      </div>
      <div className="rp-field">
        <label htmlFor="fb-paid-through">Or pick a custom date</label>
        <input
          id="fb-paid-through"
          type="date"
          value={value}
          min={earliest}
          max={latest}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </>
  );
}
