import { NavLink } from "react-router-dom";

const LINKS = [
  { to: "/challenge", label: "Leaderboard", end: true },
  { to: "/challenge/nominate", label: "Nominate", end: false },
  { to: "/challenge/payouts", label: "Payout ledger", end: false },
] as const;

export default function ChallengeSubnav() {
  return (
    <nav className="sq-subnav" aria-label="Challenge pages">
      {LINKS.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          className={({ isActive }) => (isActive ? "is-on" : undefined)}
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
