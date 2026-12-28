import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { INVITE_NATIVE_TEXT, inviteNativeShareData, inviteShareText, memberInviteUrl } from "../src/invite/memberInvite";

const ID = "a1111111-1111-4111-8111-111111111111";
const ORIGIN = "https://stayblz-app.com";

test("SB-116: navigator.share gets text without the invite link or trailing colon, and the link only in url", () => {
  const url = memberInviteUrl(ID, ORIGIN);
  const data = inviteNativeShareData(url);
  assert.equal(data.title, "Join me on Stayblz");
  assert.equal(data.url, url);
  assert.equal(data.text, "Join me on Stayblz — free live racing on Stayblz TV, horse alerts, and barn tools.");
  assert.equal(data.text, INVITE_NATIVE_TEXT);
  assert.ok(!data.text.includes(url));
  assert.ok(!/stayblz-app\.com|\/join|https?:/i.test(data.text));
  assert.ok(!/[:：]\s*$/.test(data.text));
});

test("SB-116: the sms: / copy fallback body still includes the invite link exactly once", () => {
  const url = memberInviteUrl(ID, ORIGIN);
  const body = inviteShareText(url);
  assert.equal(body.split(url).length - 1, 1);
  assert.ok(body.startsWith("Join me on Stayblz — free live racing on Stayblz TV, horse alerts, and barn tools:"));
  const sheet = readFileSync("src/invite/InviteSheet.tsx", "utf8");
  assert.match(sheet, /navigator\.share\(inviteNativeShareData\(url\)\)/);
  assert.match(sheet, /sms:\?&body=\$\{encodeURIComponent\(text\)\}/);
  assert.ok(!/navigator\.share\(\{[^}]*\btext\b/.test(sheet));
});

test("SB-116: the default link preview title is capitalized", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /property="og:title" content="Stayblz — Horse Racing, Horses, and Stables in One Place"/);
  assert.ok(!html.includes("horse racing, horses and stables in one place"));
});
