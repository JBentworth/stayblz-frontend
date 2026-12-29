import assert from "node:assert/strict";
import { test } from "node:test";
import { accountMatchesQuery, canModerateAccount, type AccountRow } from "../src/pages/admin/accountModeration.ts";
import type { User } from "../src/types.ts";

const member: AccountRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "hipcheck@example.test",
  name: "Hip Check",
  role: "member",
  status: "active",
  statusReason: "",
  createdAt: "2026-12-01T00:00:00Z",
  mfaEnabled: false,
};
const adminAccount: AccountRow = { ...member, id: "22222222-2222-4222-8222-222222222222", email: "pat@example.test", name: "Pat Admin", role: "admin" };
const superAccount: AccountRow = { ...member, id: "33333333-3333-4333-8333-333333333333", email: "owner@example.test", name: "Sam Super", role: "superadmin" };

const staff = (role: string, id: string): User => ({
  id,
  username: `${role}@example.test`,
  displayName: role,
  role,
  platformRole: role,
});

test("search matches Hip Check by name or email", () => {
  assert.equal(accountMatchesQuery(member, "Hip Check"), true);
  assert.equal(accountMatchesQuery(member, "hipcheck@"), true);
  assert.equal(accountMatchesQuery(member, "nobody"), false);
});

test("admins moderate members only; superadmins skip themselves and other superadmins", () => {
  const admin = staff("admin", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const superadmin = staff("superadmin", superAccount.id);
  assert.equal(canModerateAccount(admin, member), true);
  assert.equal(canModerateAccount(admin, adminAccount), false);
  assert.equal(canModerateAccount(admin, superAccount), false);
  assert.equal(canModerateAccount(admin, { ...member, id: admin.id }), false);
  assert.equal(canModerateAccount(superadmin, member), true);
  assert.equal(canModerateAccount(superadmin, adminAccount), true);
  assert.equal(canModerateAccount(superadmin, superAccount), false);
  assert.equal(canModerateAccount(staff("member", member.id), member), false);
});
