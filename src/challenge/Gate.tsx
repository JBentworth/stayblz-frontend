import type { ReactNode } from "react";
import { useAuth } from "../auth";
import StatusPage from "../components/status/StatusPage";
import { canSeeRacingChallenge } from "./access";

/** Signed-in Challenge pages. Hidden as not found unless this account is on the preview allowlist. */
export function ChallengeOn({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!canSeeRacingChallenge(user)) return <StatusPage kind="not-found" />;
  return children;
}
