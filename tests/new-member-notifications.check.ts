import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  batchTitle,
  categoryLevelFor,
  connectLabel,
  followLabel,
  isBatchNewMemberAlert,
  isNewMemberAlert,
  joinedTitle,
  membersFromAlert,
  parseNewMember,
  parseNewMemberList,
  prefsFromLevel,
  publicLine,
} from "../src/newMembers/contract.ts";

test("new member payloads read id, name, and public role or barn", () => {
  const member = parseNewMember({
    userId: "m1",
    displayName: "Ava Example",
    racingRole: "Trainer",
    barnName: "Example Farm",
    isFollowing: false,
    friendStatus: "requested",
  });
  assert.equal(member?.id, "m1");
  assert.equal(member?.name, "Ava Example");
  assert.equal(publicLine(member!), "Trainer · Example Farm");
  assert.equal(member?.friendStatus, "outgoing");
});

test("private role and barn stay hidden", () => {
  const member = parseNewMember({
    id: "m2",
    name: "Ben Example",
    role: "Owner",
    barn: "Hidden Barn",
    rolePublic: false,
    barnPublic: false,
    headline: "Stayblz member",
  });
  assert.equal(member?.role, null);
  assert.equal(member?.barn, null);
  assert.equal(publicLine(member!), "Stayblz member");
});

test("recent list accepts members, items, people, or a bare array", () => {
  assert.equal(parseNewMemberList({ members: [{ id: "a", name: "A" }, { id: "a", name: "A" }] }).length, 1);
  assert.equal(parseNewMemberList({ items: [{ id: "b", name: "B" }] })[0]?.name, "B");
  assert.equal(parseNewMemberList({ people: [{ id: "c", name: "C" }] })[0]?.id, "c");
  assert.equal(parseNewMemberList([{ id: "d", name: "D" }])[0]?.name, "D");
});

test("backend PR 518 list rows read nested connect and follow state", () => {
  const member = parseNewMember({
    id: "m1",
    name: "Nina New",
    joinedAt: "2026-12-30T04:00:00Z",
    connect: { status: "outgoing", canConnect: false },
    follow: { isFollowing: true, followsYou: false, canFollow: false },
  });
  assert.equal(member?.friendStatus, "outgoing");
  assert.equal(member?.isFollowing, true);
  assert.equal(member?.canConnect, false);
  assert.equal(member?.canFollow, false);
});

test("single and batched alerts are recognised from kind, title, or count", () => {
  assert.equal(isNewMemberAlert({ kind: "new_member_join", title: "New member", body: "Ava Example just joined Stayblz" }), true);
  assert.equal(isNewMemberAlert({ kind: "member", title: "New member", body: "Ava Example just joined Stayblz" }), false);
  assert.equal(isBatchNewMemberAlert({ kind: "new_member_join", title: "New members", body: "3 new members joined Stayblz", link: "/community/new-members" }), true);
  assert.equal(isBatchNewMemberAlert({ kind: "new_member_join", title: "New member", body: "Ava Example just joined Stayblz", link: "/community/people/m1" }), false);
  assert.equal(joinedTitle("Ava Example"), "Ava Example just joined Stayblz");
  assert.equal(batchTitle(3), "3 new members joined");
});

test("alert members fall back to the actor when the payload has no list", () => {
  const members = membersFromAlert({
    actorId: "m1",
    actorName: "Ava Example",
    title: "New member",
    body: "Ava Example just joined Stayblz",
    link: "/community/people/m1",
  });
  assert.equal(members[0]?.id, "m1");
  assert.equal(members[0]?.name, "Ava Example");
  assert.equal(membersFromAlert({ members: [{ id: "m2", name: "Ben Example" }, { id: "m3", name: "Cara Example" }] }).length, 2);
});

test("Connect and Follow labels match the requested in-place states", () => {
  assert.equal(connectLabel("none"), "Connect");
  assert.equal(connectLabel("outgoing"), "Requested");
  assert.equal(connectLabel("friends"), "Connected");
  assert.equal(followLabel(false), "Follow");
  assert.equal(followLabel(true), "Following");
  assert.deepEqual(prefsFromLevel("bell"), { inApp: true, push: false });
  assert.equal(categoryLevelFor(true, true), "all");
  assert.equal(categoryLevelFor(true, false), "bell");
  assert.equal(categoryLevelFor(false, false), "off");
});

test("the feature stays behind the Vite and API flags, and is wired into the main surfaces", () => {
  const flags = readFileSync(new URL("../src/features/flags.ts", import.meta.url), "utf8");
  assert.match(flags, /newMemberNotifications/);
  assert.match(flags, /VITE_FLAG_NEW_MEMBER_NOTIFICATIONS/);
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /path="\/community\/new-members"/);
  assert.match(app, /path="\/community\/new"/);
  const dash = readFileSync(new URL("../src/pages/Dashboard.tsx", import.meta.url), "utf8");
  assert.match(dash, /NewOnStayblzCard/);
  const feeds = readFileSync(new URL("../src/pages/Feeds.tsx", import.meta.url), "utf8");
  assert.match(feeds, /NewOnStayblzCard/);
  const profile = readFileSync(new URL("../src/pages/MemberProfile.tsx", import.meta.url), "utf8");
  assert.match(profile, /NewMemberActions/);
  const settings = readFileSync(new URL("../src/pages/account/AccountNotifications.tsx", import.meta.url), "utf8");
  assert.match(settings, /NewMembersSettings/);
  const bell = readFileSync(new URL("../src/notifications/NotificationUI.tsx", import.meta.url), "utf8");
  assert.match(bell, /NewMemberNotice/);
});
