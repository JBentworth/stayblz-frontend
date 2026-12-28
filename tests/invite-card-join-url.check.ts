import assert from "node:assert/strict";
import { test } from "node:test";
import { inviteCardJoinUrl } from "../src/invite/memberInvite";

const ID = "a1111111-1111-4111-8111-111111111111";
const ORIGIN = "https://stayblz-app.com";

test("the older Invite & Share card link lands on /join and keeps its ref and UTM tags", () => {
  assert.equal(
    inviteCardJoinUrl(`${ORIGIN}/?ref=${ID}&utm_source=invite&utm_medium=referral&utm_campaign=member_invite`, ORIGIN),
    `${ORIGIN}/join?ref=${ID}&utm_source=invite&utm_medium=referral&utm_campaign=member_invite`,
  );
});

test("a relative growth link is shown as a full /join URL on this site", () => {
  assert.equal(
    inviteCardJoinUrl(`/?ref=${ID}&utm_source=invite&utm_medium=referral&utm_campaign=member_invite`, "http://127.0.0.1:5178"),
    `http://127.0.0.1:5178/join?ref=${ID}&utm_source=invite&utm_medium=referral&utm_campaign=member_invite`,
  );
});

test("links already on /join, links without a ref, and other paths are left alone", () => {
  const joined = `${ORIGIN}/join?ref=${ID}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`;
  assert.equal(inviteCardJoinUrl(joined, ORIGIN), joined);
  assert.equal(inviteCardJoinUrl(`${ORIGIN}/`, ORIGIN), `${ORIGIN}/`);
  assert.equal(inviteCardJoinUrl(`${ORIGIN}/p/post-1?ref=${ID}`, ORIGIN), `${ORIGIN}/p/post-1?ref=${ID}`);
  assert.equal(inviteCardJoinUrl("", ORIGIN), "");
});
