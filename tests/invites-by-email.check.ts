import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  barnInviteJoinUrl,
  deliveryNotice,
  emailInvitePath,
  horseInviteJoinUrl,
  isJoinInviteDestination,
  normalizeInviteEmail,
  normalizeInvitePhone,
  readEmailInvite,
  shareLabel,
} from "../src/invite/emailInvites.ts";

const TOKEN = "a".repeat(64);

describe("invites by email helpers", () => {
  it("reads barn and horse invite tokens from /join", () => {
    assert.deepEqual(readEmailInvite(`?stableInvite=${TOKEN}`), { kind: "barn", token: TOKEN });
    assert.deepEqual(readEmailInvite(`horseInvite=${TOKEN}`), { kind: "horse", token: TOKEN });
    assert.equal(readEmailInvite("?ref=not-a-token"), null);
    assert.equal(readEmailInvite(`?horseInvite=${"A".repeat(64)}`)?.token, TOKEN);
    assert.equal(readEmailInvite("?horseInvite=short"), null);
  });

  it("builds join links and share labels", () => {
    assert.equal(barnInviteJoinUrl(TOKEN, "https://stayblz-app.com/"), `https://stayblz-app.com/join?stableInvite=${TOKEN}`);
    assert.equal(horseInviteJoinUrl(TOKEN, "https://stayblz-app.com"), `https://stayblz-app.com/join?horseInvite=${TOKEN}`);
    assert.equal(emailInvitePath({ kind: "horse", token: TOKEN }), `/join?horseInvite=${TOKEN}`);
    assert.equal(shareLabel(2500), "25%");
    assert.equal(shareLabel(null), "");
  });

  it("accepts a US phone or a blank phone, and rejects a bad email", () => {
    assert.equal(normalizeInviteEmail(" Jason.Hall@Example.Test "), "jason.hall@example.test");
    assert.equal(normalizeInviteEmail("not-an-email"), null);
    assert.deepEqual(normalizeInvitePhone(""), { ok: true, phone: null });
    assert.deepEqual(normalizeInvitePhone("(505) 555-0100"), { ok: true, phone: "+15055550100" });
    assert.deepEqual(normalizeInvitePhone("123"), { ok: false });
  });

  it("explains delivery without claiming a text was sent", () => {
    assert.match(deliveryNotice({ email: "sent", text: "texting_unavailable" }, true), /Text invites are coming soon/);
    assert.match(deliveryNotice({ email: "off", text: "skipped" }, true), /copy the link/i);
    assert.match(deliveryNotice(undefined, false), /no email was sent/);
  });

  it("treats only /join invite addresses as sign-in returns", () => {
    assert.equal(isJoinInviteDestination(`/join?horseInvite=${TOKEN}`), true);
    assert.equal(isJoinInviteDestination(`/join?stableInvite=${TOKEN}`), true);
    assert.equal(isJoinInviteDestination("/join?ref=abc"), false);
    assert.equal(isJoinInviteDestination("/dashboard"), false);
  });
});
