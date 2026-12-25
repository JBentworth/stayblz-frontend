import { isNonClaimingRace, raceMoneyView, runnerClaimText } from "./raceMoney";
import { formatRaceSexRestriction, isFemaleRaceSex } from "./raceSexRestriction";

export function RaceSexPill({ race }: { race: unknown }) {
  const label = formatRaceSexRestriction(race);
  if (!label) return null;
  return (
    <span className={`sd-money-pill sd-sex-pill${isFemaleRaceSex(label) ? " is-female" : ""}`}>
      {label}
    </span>
  );
}

/** Glass pills: sex restriction, Purse $36,000 and, on a claiming race, Claim $25,000 or Claim $20,000–$25,000. */
export function RaceMoneyPills({ race, prominent = false }: { race: unknown; prominent?: boolean }) {
  const view = raceMoneyView(race);
  const sex = formatRaceSexRestriction(race);
  if (!view.purse && !view.claim && !sex) return null;
  return (
    <span className={`sd-money${prominent ? " is-head" : ""}`}>
      {sex ? <RaceSexPill race={race} /> : null}
      {view.purse && (
        <span className="sd-money-pill">
          <span className="sd-money-k">Purse</span>
          {view.purse}
        </span>
      )}
      {view.claim && (
        <span className="sd-money-pill">
          <span className="sd-money-k">Claim</span>
          {view.claim}
        </span>
      )}
    </span>
  );
}

/** Optional or variable claiming: this runner's own price, when the API sent one. */
export function RunnerClaimTag({ race, runner }: { race: unknown; runner: unknown }) {
  if (isNonClaimingRace(race)) return null;
  const text = runnerClaimText(runner, raceMoneyView(race).currency);
  if (!text) return null;
  return (
    <span className="sd-money-pill is-tag">
      <span className="sd-money-k">Claim</span>
      {text}
    </span>
  );
}
