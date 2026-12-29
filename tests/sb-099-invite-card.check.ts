import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { memberInviteUrl } from "../src/invite/memberInvite";

const ID = "a1111111-1111-4111-8111-111111111111";

test("the dashboard invite card uses the same personal link as the header Invite sheet", () => {
  const card = readFileSync(new URL("../src/components/overview/GrowthCards.tsx", import.meta.url), "utf8");
  assert.match(card, /memberInviteUrl\(user\.id\)/);
  assert.match(card, /InviteSheet/);
  assert.equal(
    memberInviteUrl(ID, "https://stayblz-app.com"),
    `https://stayblz-app.com/join?ref=${ID}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`,
  );
});
