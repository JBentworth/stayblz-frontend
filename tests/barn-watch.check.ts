import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cameraBadge,
  camerasFrom,
  moveId,
  tokenFrom,
  watchAlertsFrom,
  watchEventsFrom,
  watchInviteCreatedFrom,
  watchInvitesFrom,
  watchOnCallFrom,
} from "../src/barn-watch/parse.ts";
import {
  attachPlaybackToken,
  hlsPlaylistPath,
  reconnectDelayMs,
  shouldGiveUpReconnect,
  tokenRefreshDelayMs,
} from "../src/barn-watch/playback.ts";

test("camerasFrom accepts the barn camera list and rejects a stub object", () => {
  const cameras = camerasFrom([
    { id: "cam-1", name: "Foaling stall", status: "test", isTest: true, playbackPath: "/api/barns/b1/cameras/cam-1/hls/index.m3u8" },
    { id: "cam-2", name: "Aisle", status: "offline", isTest: false, playbackPath: "" },
  ]);
  assert.equal(cameras?.length, 2);
  assert.equal(cameras?.[0]?.isTest, true);
  assert.equal(cameraBadge(cameras![0]!), "TEST FEED");
  assert.equal(cameraBadge(cameras![1]!), "Offline");
  assert.equal(camerasFrom({}), null);
  assert.equal(camerasFrom(null), null);
});

test("tokenFrom reads the playback token payload", () => {
  assert.deepEqual(tokenFrom({ token: "abc", expiresAt: "2027-01-01T04:00:00.000Z" }), {
    token: "abc",
    expiresAt: "2027-01-01T04:00:00.000Z",
  });
  assert.equal(tokenFrom({ expiresAt: "2027-01-01T04:00:00.000Z" }), null);
});

test("playback URLs keep the camera token on playlist and segment requests", () => {
  assert.equal(
    attachPlaybackToken("/api/barns/b1/cameras/c1/hls/index.m3u8", "tok-1"),
    "/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-1",
  );
  assert.equal(
    attachPlaybackToken("https://stayblz.test/api/barns/b1/cameras/c1/hls/seg0.ts?foo=1", "tok-2"),
    "https://stayblz.test/api/barns/b1/cameras/c1/hls/seg0.ts?foo=1&t=tok-2",
  );
  assert.equal(
    attachPlaybackToken("/api/barns/b1/cameras/c1/hls/seg0.ts?t=old", "fresh"),
    "/api/barns/b1/cameras/c1/hls/seg0.ts?t=fresh",
  );
  assert.equal(hlsPlaylistPath("barn 1", "cam/1"), "/api/barns/barn%201/cameras/cam%2F1/hls/index.m3u8");
});

test("token refresh runs before the 10 minute expiry", () => {
  const now = Date.parse("2027-01-01T03:00:00.000Z");
  const expires = "2027-01-01T03:10:00.000Z";
  assert.equal(tokenRefreshDelayMs(expires, now), 9 * 60_000);
  assert.equal(tokenRefreshDelayMs("not-a-date", now), 8 * 60_000);
  assert.equal(tokenRefreshDelayMs("2027-01-01T03:00:10.000Z", now), 5_000);
});

test("watch invite lists, created invites, and alert prefs parse cleanly", () => {
  const list = watchInvitesFrom({
    viewers: [{ id: "v1", name: "Sam", email: "sam@example.test" }],
    invites: [{ id: "i1", email: "pat@example.test", status: "pending", link: "https://stayblz.test/barn-watch/invite/abcd1234" }],
  });
  assert.equal(list.viewers[0]?.name, "Sam");
  assert.equal(list.invites[0]?.email, "pat@example.test");
  assert.deepEqual(watchInviteCreatedFrom({ id: "i2", link: "/barn-watch/invite/xyz", sent: { email: false, sms: false } }), {
    id: "i2",
    link: "/barn-watch/invite/xyz",
    sent: { email: false, sms: false },
  });
  assert.deepEqual(watchAlertsFrom({ inApp: true, sms: false, email: true, call: true }), {
    inApp: true,
    sms: false,
    email: true,
    call: true,
  });
  assert.deepEqual(watchOnCallFrom({ userIds: ["b", "a", "b"] }).userIds, ["b", "a"]);
  assert.deepEqual(moveId(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.equal(watchEventsFrom({ events: [{ id: "e1", message: "Mare is foaling", acknowledgedBy: { name: "Ada" } }] })[0]?.acknowledgedBy, "Ada");
});

test("reconnect uses exponential backoff and then stops", () => {
  assert.equal(reconnectDelayMs(1), 1000);
  assert.equal(reconnectDelayMs(2), 2000);
  assert.equal(reconnectDelayMs(3), 4000);
  assert.equal(reconnectDelayMs(8), 15_000);
  assert.equal(shouldGiveUpReconnect(3), false);
  assert.equal(shouldGiveUpReconnect(4), true);
});
