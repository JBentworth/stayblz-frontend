/** Cached sign-in snapshot: restore only a fully signed-in user, and drop it with the session hint. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";

class Store {
  private rows = new Map<string, string>();
  get length() {
    return this.rows.size;
  }
  key(i: number) {
    return [...this.rows.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.rows.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.rows.set(k, String(v));
  }
  removeItem(k: string) {
    this.rows.delete(k);
  }
  clear() {
    this.rows.clear();
  }
}
const local = new Store();
Object.assign(globalThis, { localStorage: local });
const {
  USER_SNAPSHOT_KEY,
  cachedUserSnapshot,
  canCacheUserSnapshot,
  rememberSession,
  rememberUserSnapshot,
  sessionHint,
} = await import("../src/sessionHint.ts");

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
};

beforeEach(() => local.clear());

test("a fully signed-in user is stored and restored with the session hint", () => {
  rememberSession(true);
  rememberUserSnapshot(member);
  assert.equal(sessionHint(), "in");
  assert.equal(cachedUserSnapshot()?.displayName, "Member User");
  assert.equal(cachedUserSnapshot()?.id, member.id);
  const stored = JSON.parse(local.getItem(USER_SNAPSHOT_KEY) || "null");
  assert.equal(stored.email, undefined);
  assert.equal(stored.passwordSetupRequired, undefined);
  assert.equal(stored.mfa, undefined);
});

test("2-step pending, twoFactorRequired, and View as sessions are never cached or restored", () => {
  rememberSession(true);
  rememberUserSnapshot({ ...member, mfaPending: true });
  assert.equal(local.getItem(USER_SNAPSHOT_KEY), null);
  rememberUserSnapshot({ ...member, twoFactorRequired: true } as typeof member);
  assert.equal(local.getItem(USER_SNAPSHOT_KEY), null);
  rememberUserSnapshot({ ...member, actingRole: "member", role: "member", platformRole: "admin" });
  assert.equal(local.getItem(USER_SNAPSHOT_KEY), null);
  local.setItem(USER_SNAPSHOT_KEY, JSON.stringify({ ...member, mfaPending: true }));
  assert.equal(cachedUserSnapshot(), null);
  local.setItem(USER_SNAPSHOT_KEY, JSON.stringify({ ...member, actingRole: "member" }));
  assert.equal(cachedUserSnapshot(), null);
  assert.equal(canCacheUserSnapshot({ ...member, mfaPending: true }), false);
});

test("signing out, a missing hint, or another account owner drops the snapshot", () => {
  rememberSession(true);
  rememberUserSnapshot(member);
  rememberSession(false);
  assert.equal(sessionHint(), "out");
  assert.equal(local.getItem(USER_SNAPSHOT_KEY), null);
  rememberSession(true);
  rememberUserSnapshot(member);
  local.setItem("stayblz.account-owner", "someone-else");
  assert.equal(cachedUserSnapshot(), null);
  local.removeItem("stayblz.session");
  assert.equal(cachedUserSnapshot(), null);
});

test("boot.js aborts a stalled session check after 20 seconds", () => {
  const source = readFileSync("public/boot.js", "utf8");
  assert.match(source, /AbortController/);
  assert.match(source, /20000/);
  assert.match(source, /controller\.abort\(\)/);
});

test("startup auth reuses one boot.js session check with a 20s timeout", () => {
  const source = readFileSync("src/auth.tsx", "utf8");
  assert.match(source, /sessionRestoreFlight/);
  assert.match(source, /STARTUP_TIMEOUT_MS = 20_000/);
  assert.match(source, /cachedUserSnapshot\(\)/);
  assert.match(source, /timeoutMs: STARTUP_TIMEOUT_MS/);
  assert.doesNotMatch(source, /controller\.abort\(\)/);
});
