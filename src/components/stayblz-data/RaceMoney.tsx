import { isNonClaimingRace, raceMoneyView, runnerClaimText } from "./raceMoney";

/** Glass pills: Purse $36,000 and, on a claiming race, Claim $25,000 or Claim $20,000–$25,000. */
export function RaceMoneyPills({ race, prominent = false }: { race: unknown; prominent?: boolean }) {
  const view = raceMoneyView(race);
  if (!view.purse && !view.claim) return null;
  return (
    <span className={`sd-money${prominent ? " is-head" : ""}`}>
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
