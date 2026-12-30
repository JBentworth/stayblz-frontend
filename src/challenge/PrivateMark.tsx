import { useAuth } from "../auth";
import { RACING_CHALLENGE_PRIVATE_HINT, racingChallengeShowsPrivateMark } from "./access";

const LockIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/** Tiny private mark. Hidden automatically when the challenge is opened to everyone. */
export default function RacingChallengePrivateMark({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  if (!racingChallengeShowsPrivateMark(user)) return null;
  return (
    <span
      className={compact ? "gx-challenge-private" : "sq-private-badge"}
      title={RACING_CHALLENGE_PRIVATE_HINT}
      aria-label={compact ? "Private" : undefined}
    >
      <LockIcon />
      {compact ? null : "Private"}
    </span>
  );
}
