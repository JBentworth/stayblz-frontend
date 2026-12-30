import { NavLink } from "react-router-dom";
import { challengePagePath } from "./breed";
import type { ChallengeBreed } from "./types";

const LINKS = [
  { to: "/challenge", label: "Leaderboard", end: true },
  { to: "/challenge/nominate", label: "Nominate", end: false },
  { to: "/challenge/payouts", label: "Payout ledger", end: false },
] as const;

export default function ChallengeSubnav({ breed = "QH" }: { breed?: ChallengeBreed }) {
  return (
    <nav className="sq-subnav" aria-label="Challenge pages">
      {LINKS.map((link) => (
        <NavLink
          key={link.to}
          to={challengePagePath(link.to, breed)}
          end={link.end}
          className={({ isActive }) => (isActive ? "is-on" : undefined)}
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
