import type { UsageMeter as Meter } from "./platformPlansApi";

export default function UsageMeter({ meter }: { meter: Meter }) {
  const pct = meter.included > 0 ? Math.min(100, Math.round((meter.used / meter.included) * 100)) : meter.used > 0 ? 100 : 0;
  return (
    <div className={`bl-usage${meter.atCap ? " is-cap" : meter.warn ? " is-warn" : ""}`}>
      <div className="bl-usage-row">
        <strong>{meter.label.replace(/ this month$/, "")}</strong>
        {meter.overage > 0 ? <span>{meter.overage} over</span> : <span>{meter.remaining} left</span>}
      </div>
      <div className="bl-usage-bar" role="meter" aria-valuemin={0} aria-valuemax={meter.included || meter.cap} aria-valuenow={meter.used} aria-label={meter.label}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
