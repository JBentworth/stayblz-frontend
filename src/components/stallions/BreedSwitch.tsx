import { Link } from "react-router-dom";
import { MARKETS, OTHER_BREEDS, searchWithoutBreed } from "./breeds";

/** The two markets, always visible, so a visitor never lands in a mixed list by clearing a filter. */
export default function BreedSwitch({
  current,
  search,
  counts,
  hideOther = false,
}: {
  current: string;
  search: string;
  counts?: Map<string, number>;
  /** Already inside Other breeds, so the extra link would only point at this page. */
  hideOther?: boolean;
}) {
  const kept = searchWithoutBreed(search);
  const otherCount = OTHER_BREEDS.reduce((sum, breed) => sum + (counts?.get(breed.value) ?? 0), 0);
  const inOther = OTHER_BREEDS.some((breed) => breed.value === current);
  return (
    <div className="st-breed-bar">
      <nav className="st-breed-switch" aria-label="Stallion breed">
        {MARKETS.map((market) => {
          const on = current === market.value;
          const count = counts?.get(market.value);
          return (
            <Link
              key={market.value}
              to={{ pathname: market.path, search: kept }}
              className={on ? "is-on" : undefined}
              aria-current={on ? "page" : undefined}
            >
              <span className="st-breed-mark">{market.short}</span>
              <strong>{market.title}</strong>
              {count !== undefined && <small>{count === 1 ? "1 listed" : `${count.toLocaleString("en-US")} listed`}</small>}
            </Link>
          );
        })}
      </nav>
      {!hideOther && !inOther && otherCount > 0 && (
        <p className="st-muted st-breed-other">
          <Link to={{ pathname: "/stallions/other", search: kept }}>Other breeds</Link>
          <span> · {otherCount === 1 ? "1 listed" : `${otherCount.toLocaleString("en-US")} listed`}</span>
        </p>
      )}
    </div>
  );
}

/** One link per non-market breed. Each list is its own page; they are not shown together. */
export function OtherBreedLinks({
  current,
  search,
  counts,
}: {
  current: string;
  search: string;
  counts?: Map<string, number>;
}) {
  const kept = searchWithoutBreed(search);
  return (
    <nav className="st-breed-sub" aria-label="Other breeds">
      {OTHER_BREEDS.map((breed) => {
        const on = current === breed.value;
        const count = counts?.get(breed.value);
        return (
          <Link key={breed.value} to={{ pathname: `/stallions/other/${breed.value}`, search: kept }} className={on ? "is-on" : undefined} aria-current={on ? "page" : undefined}>
            {breed.label}
            {count !== undefined ? ` (${count})` : ""}
          </Link>
        );
      })}
    </nav>
  );
}
