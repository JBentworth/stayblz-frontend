import type { StakeResult } from "./stakeWindow";

/** Winner, 2nd, and 3rd from a verified matched result. Nothing is invented. */
export default function StakeResults({ result }: { result: StakeResult | null | undefined }) {
  if (!result) return null;
  const rows = [
    result.winner ? { place: "Winner", name: result.winner } : null,
    result.second ? { place: "2nd", name: result.second } : null,
    result.third ? { place: "3rd", name: result.third } : null,
  ].filter((row): row is { place: string; name: string } => !!row);
  if (!rows.length && !result.chartUrl) return null;
  return (
    <div className="nom-results">
      <p className="nom-kicker">Results</p>
      {rows.length ? (
        <ol className="nom-results-list">
          {rows.map((row) => (
            <li key={row.place}>
              <span>{row.place}</span>
              <strong>{row.name}</strong>
            </li>
          ))}
        </ol>
      ) : null}
      {result.chartUrl ? (
        <a className="nom-btn nom-btn-quiet" href={result.chartUrl} target="_blank" rel="noreferrer">
          Full race chart
        </a>
      ) : null}
    </div>
  );
}
