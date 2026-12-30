/**
 * Stayblz Racing Challenge preview gate.
 * Empty env falls back to the default preview account. Set
 * VITE_RACING_CHALLENGE_ALLOWED_USER_IDS to a comma-separated list, or `*` to open
 * the challenge to every signed-in user.
 */

export const RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS = "fee2bc5f-3d44-4e28-a92f-635c3e97876a";
export const RACING_CHALLENGE_PRIVATE_HINT = "Only visible to you — not live yet";

type ChallengeViewer = { id?: string | null } | null | undefined;

function viteEnv(): Record<string, string | undefined> | undefined {
  return (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
}

export function racingChallengeAllowedUserIds(
  raw = String(viteEnv()?.VITE_RACING_CHALLENGE_ALLOWED_USER_IDS ?? "").trim(),
): string[] {
  const source = raw || RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS;
  if (source === "*") return ["*"];
  return [...new Set(source.split(",").map((id) => id.trim()).filter(Boolean))];
}

/** True while the challenge is limited to the allowlist. `*` opens it to everyone. */
export function racingChallengeIsGated(allowed = racingChallengeAllowedUserIds()): boolean {
  return !allowed.includes("*");
}

export function canSeeRacingChallenge(
  user: ChallengeViewer,
  allowed = racingChallengeAllowedUserIds(),
): boolean {
  if (!racingChallengeIsGated(allowed)) return true;
  const id = String(user?.id ?? "").trim();
  return Boolean(id) && allowed.includes(id);
}

/** Private mark is only for allowed preview users while the challenge is still gated. */
export function racingChallengeShowsPrivateMark(
  user: ChallengeViewer,
  allowed = racingChallengeAllowedUserIds(),
): boolean {
  return racingChallengeIsGated(allowed) && canSeeRacingChallenge(user, allowed);
}
