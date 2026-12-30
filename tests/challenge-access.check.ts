import assert from "node:assert/strict";
import test from "node:test";
import {
  canSeeRacingChallenge,
  racingChallengeAllowedUserIds,
  racingChallengeIsGated,
  racingChallengeShowsPrivateMark,
  RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS,
} from "../src/challenge/access.ts";

const preview = { id: RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS };
const other = { id: "member" };

test("empty env keeps the default preview account and stays gated", () => {
  assert.deepEqual(racingChallengeAllowedUserIds(""), [RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS]);
  assert.equal(racingChallengeIsGated(racingChallengeAllowedUserIds("")), true);
  assert.equal(canSeeRacingChallenge(preview, racingChallengeAllowedUserIds("")), true);
  assert.equal(canSeeRacingChallenge(other, racingChallengeAllowedUserIds("")), false);
  assert.equal(canSeeRacingChallenge(null, racingChallengeAllowedUserIds("")), false);
  assert.equal(racingChallengeShowsPrivateMark(preview, racingChallengeAllowedUserIds("")), true);
  assert.equal(racingChallengeShowsPrivateMark(other, racingChallengeAllowedUserIds("")), false);
});

test("comma-separated ids stay gated and the private mark follows the allowlist", () => {
  const allowed = racingChallengeAllowedUserIds(` ${preview.id}, extra-user `);
  assert.deepEqual(allowed, [preview.id, "extra-user"]);
  assert.equal(canSeeRacingChallenge({ id: "extra-user" }, allowed), true);
  assert.equal(canSeeRacingChallenge(other, allowed), false);
  assert.equal(racingChallengeShowsPrivateMark({ id: "extra-user" }, allowed), true);
});

test("star opens the challenge to everyone and hides the private mark", () => {
  const allowed = racingChallengeAllowedUserIds("*");
  assert.equal(racingChallengeIsGated(allowed), false);
  assert.equal(canSeeRacingChallenge(other, allowed), true);
  assert.equal(canSeeRacingChallenge(null, allowed), true);
  assert.equal(racingChallengeShowsPrivateMark(preview, allowed), false);
  assert.equal(racingChallengeShowsPrivateMark(other, allowed), false);
});
