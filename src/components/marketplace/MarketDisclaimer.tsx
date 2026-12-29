import { Link } from "react-router-dom";

/** Where the full wording lives: Terms of Service → "Marketplace and Stallions" (content/legal.ts, section id "marketplace"). */
export const MARKET_RULES = "/terms#marketplace";

/**
 * The short Marketplace disclaimer (boss, 2026-11-29: "we need some sort of disclaimer for the marketplace").
 * `newTab` for places where leaving would lose work in progress (the listing form with uploads).
 */
export default function MarketDisclaimer({ className, newTab = false }: { className?: string; newTab?: boolean }) {
  return (
    <p className={`mk-disclaimer${className ? ` ${className}` : ""}`}>
      Stayblz only connects buyers and sellers. We don't inspect horses or check sellers, and we aren't part of any sale.
      Check the horse, its papers and the seller yourself.{" "}
      {newTab ? (
        <a href={MARKET_RULES} target="_blank" rel="noopener">
          Marketplace rules
        </a>
      ) : (
        <Link to={MARKET_RULES}>Marketplace rules</Link>
      )}
    </p>
  );
}
