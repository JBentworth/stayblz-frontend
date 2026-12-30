import { NavLink } from "react-router-dom";
import { useAuth } from "../auth";
import { canOpenChallengeAdmin } from "./adminAccess";

const LINKS = [
  { to: "/challenge", label: "Leaderboard", end: true },
  { to: "/challenge/nominate", label: "Nominate", end: false },
  { to: "/challenge/payouts", label: "Payout ledger", end: false },
] as const;

export default function ChallengeSubnav() {
  const { user } = useAuth();
  const showAdmin = canOpenChallengeAdmin(user);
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
      {showAdmin ? (
        <NavLink to="/challenge/admin" className={({ isActive }) => (isActive ? "is-on" : undefined)}>
          Admin
        </NavLink>
      ) : null}
    </nav>
  );
}
