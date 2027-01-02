import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  cameraBadge,
  camerasFrom,
  moveId,
  tokenFrom,
  watchAlertsFrom,
  watchEventsFrom,
  formatBarnTime,
  severityLabel,
  watchInviteCreatedFrom,
  watchInvitesFrom,
  watchOnCallFrom,
  watchSearchPeopleFrom,
  watchInviteTargetsFrom,
  watchMemberInviteCreatedFrom,
  watchMemberInvitePreviewFrom,
  guestInviteReady,
} from "../src/barn-watch/parse.ts";
import { eventSnapshotPath, eventSnapshotView, resetWatchSnapshotCache, watchSnapshotBlob } from "../src/barn-watch/eventSnapshot.ts";
import {
  attachPlaybackToken,
  hlsPlaybackMode,
  hlsPlaylistPath,
  isBarnWatchProxyUrl,
  nativeTokenRefreshAction,
  reconnectDelayMs,
  shouldGiveUpReconnect,
  shouldMintPlaybackToken,
  shouldResetBackoff,
  snapshotPath,
  tokenNeedsRefresh,
  tokenRefreshDelayMs,
  tokenStillValid,
  formatCountdown,
} from "../src/barn-watch/playback.ts";
import { runScheduledTokenRefresh } from "../src/barn-watch/tokenRefresh.ts";
import {
  fetchCameraTokenGated,
  noteTokenRateLimit,
  resetTokenFetchGate,
  tokenFetchesForFailingTiles,
  tokenFetchesInWindow,
  tokenGateCooldownRemainingMs,
} from "../src/barn-watch/tokenGate.ts";
import { ApiError } from "../src/api.ts";
import { camerasForGrid, defaultGridLayout, layoutStorageKey, liveTileCap, parseGridLayout, preferThumbnails, readStoredGridLayout, writeStoredGridLayout } from "../src/barn-watch/grid.ts";
import { discoveredCamerasFrom, modeLabel, monitoringFrom, pairingCodeFrom, watchDevicesFrom } from "../src/barn-watch/parse.ts";
import {
  actionFeedback,
  clearAllCopy,
  eventHeading,
  eventTypeLabel,
  isCriticalAlert,
  pauseStripCopy,
  rollupCopy,
  suppressedReasonLabel,
  alertGroupLabel,
  alarmsBarLabel,
  groupActiveAlerts,
  alertControlErrorMessage,
  duringCleaningPause,
} from "../src/barn-watch/alertCopy.ts";
import { alertActionFrom, cameraPauseFrom, clearAllFrom } from "../src/barn-watch/api.ts";
import { fmtTime } from "../src/appTime.ts";
import { kitForCameraCount } from "../src/barn-watch/kit.ts";
import {
  bufferedAheadSeconds,
  hlsAuthConfig,
  hlsCellularLoadPolicy,
  hlsFatalNetworkRecovery,
  hlsLivePlaybackConfig,
  hlsSessionRestart,
} from "../src/barn-watch/hlsLoader.ts";
import {
  feedInterrupted,
  framesAreFrozen,
  hlsErrorNeedsRecovery,
  liveEdgeSeekTarget,
  nextRecoveryAction,
  playbackBadge,
  playbackHasStalled,
  playerStatusChip,
  resumeClockAfterHidden,
  shouldRestartAfterResume,
  showBufferingDot,
  stallDisplayHealth,
  tileIdleLabel,
  tileStatusBadge,
} from "../src/barn-watch/recover.ts";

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
  const paused = camerasFrom([{ id: "cam-3", name: "Stall 2", status: "live", pausedUntil: "2027-01-01T20:45:00.000Z", pausedBy: "user-1" }]);
  assert.equal(paused?.[0]?.pausedUntil, "2027-01-01T20:45:00.000Z");
  assert.equal(paused?.[0]?.pausedBy, "user-1");
});

test("tokenFrom reads the playback token payload", () => {
  assert.deepEqual(tokenFrom({ token: "abc", expiresAt: "2027-01-01T04:00:00.000Z", playbackPath: "/api/barns/b1/cameras/c1/hls/index.m3u8?t=abc" }), {
    token: "abc",
    expiresAt: "2027-01-01T04:00:00.000Z",
    playbackPath: "/api/barns/b1/cameras/c1/hls/index.m3u8?t=abc",
  });
  assert.equal(tokenFrom({ expiresAt: "2027-01-01T04:00:00.000Z" }), null);
});

test("playback URLs keep the camera token on playlist and segment requests", () => {
  assert.equal(
    attachPlaybackToken("/api/barns/b1/cameras/c1/hls/index.m3u8", "tok-1"),
    "/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-1",
  );
  assert.equal(
    attachPlaybackToken("https://stayblz.test/api/barns/b1/cameras/c1/hls/seg0.ts?foo=1", "tok-2", "https://stayblz.test"),
    "https://stayblz.test/api/barns/b1/cameras/c1/hls/seg0.ts?foo=1&t=tok-2",
  );
  assert.equal(
    attachPlaybackToken("/api/barns/b1/cameras/c1/hls/seg0.ts?t=old", "fresh"),
    "/api/barns/b1/cameras/c1/hls/seg0.ts?t=fresh",
  );
  assert.equal(
    attachPlaybackToken("/api/barns/b1/cameras/c1/hls/hls/playlist.m3u8?id=sess1&mp4", "tok-4"),
    "/api/barns/b1/cameras/c1/hls/hls/playlist.m3u8?id=sess1&mp4&t=tok-4",
  );
  assert.equal(
    attachPlaybackToken("stream.m3u8", "tok-3", "https://stayblz.test/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-3"),
    "/api/barns/b1/cameras/c1/hls/stream.m3u8?t=tok-3",
  );
  assert.equal(isBarnWatchProxyUrl("https://stayblz.test/api/barns/b1/cameras/c1/hls/stream.m3u8", "https://stayblz.test"), true);
  assert.equal(isBarnWatchProxyUrl("https://barn-box.local/api/stream.m3u8", "https://stayblz.test"), false);
  assert.equal(hlsPlaylistPath("b1", "c1", "https://barn-box.local/api/stream.m3u8"), "/api/barns/b1/cameras/c1/hls/index.m3u8");
  assert.equal(hlsPlaylistPath("barn 1", "cam/1"), "/api/barns/barn%201/cameras/cam%2F1/hls/index.m3u8");
  assert.equal(hlsPlaylistPath("b1", "c1", "", "main"), "/api/barns/b1/cameras/c1/hls/main/index.m3u8");
  assert.equal(hlsPlaybackMode(true, "maybe"), "hls");
  assert.equal(hlsPlaybackMode(true, ""), "hls");
  assert.equal(hlsPlaybackMode(false, "maybe"), "native");
  assert.equal(hlsPlaybackMode(false, "maybe", true), "hls");
  assert.equal(hlsPlaybackMode(false, ""), "unsupported");
  assert.equal(nativeTokenRefreshAction({ authFailed: false }), "keep-src");
  assert.equal(nativeTokenRefreshAction({ authFailed: true }), "reload-src");
  assert.equal(snapshotPath("b1", "c1"), "/api/barns/b1/cameras/c1/snapshot.jpg");
  assert.equal(tokenNeedsRefresh("2027-01-01T04:10:00.000Z", Date.parse("2027-01-01T04:00:00.000Z")), false);
  assert.equal(tokenNeedsRefresh("2027-01-01T04:00:30.000Z", Date.parse("2027-01-01T04:00:00.000Z")), true);
  assert.equal(formatCountdown(601), "10:01");
});

test("grid defaults and stall names sort in natural order", () => {
  assert.equal(defaultGridLayout(390), 4);
  assert.equal(defaultGridLayout(1440), 16);
  assert.equal(liveTileCap(1, 390), 2);
  assert.equal(liveTileCap(4, 390), 16);
  assert.equal(liveTileCap(1, 1440), 16);
  assert.equal(parseGridLayout("1"), 1);
  assert.equal(parseGridLayout("3"), null);
  const memory = new Map<string, string>();
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  const previousStore = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: store } });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: store });
  writeStoredGridLayout("barn-a", 4);
  assert.equal(memory.get(layoutStorageKey("barn-a")), "4");
  assert.equal(readStoredGridLayout("barn-a", 16), 4);
  assert.equal(readStoredGridLayout("barn-b", 16), 16);
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  assert.equal(readStoredGridLayout("barn-a", 16), 16);
  writeStoredGridLayout("barn-a", 1);
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else delete (globalThis as { window?: Window }).window;
  if (previousStore) Object.defineProperty(globalThis, "localStorage", previousStore);
  else delete (globalThis as { localStorage?: Storage }).localStorage;
  assert.equal(preferThumbnails({ type: "cellular" }), true);
  assert.equal(preferThumbnails({ saveData: true }), true);
  assert.equal(preferThumbnails({ type: "wifi" }), false);
  const camera = (id: string, name: string) => ({
    id,
    name,
    hasMain: false,
    hasSnapshot: false,
    status: "live" as const,
    isTest: false,
    playbackPath: "",
    mainPlaybackPath: "",
    snapshotPath: "",
  });
  const ordered = camerasForGrid(
    [camera("c", "Stall 10"), camera("a", "Stall 2"), camera("b", "Stall 1"), camera("d", "Foaling stall")],
    new Set(["c"]),
  );
  assert.deepEqual(
    ordered.map((row) => row.name),
    ["Foaling stall", "Stall 1", "Stall 2", "Stall 10"],
  );
  const again = camerasForGrid([camera("a", "Stall 2"), camera("b", "Stall 1")], new Set(["a"]));
  assert.deepEqual(
    again.map((row) => row.name),
    ["Stall 1", "Stall 2"],
  );
  const foaling = camerasForGrid(
    [camera("b", "Foaling Stall 2"), camera("a", "Foaling Stall 1"), camera("d", "Stall 10"), camera("c", "Stall 2")],
    new Set(["b"]),
  );
  assert.deepEqual(
    foaling.map((row) => row.name),
    ["Foaling Stall 1", "Foaling Stall 2", "Stall 2", "Stall 10"],
  );
});

test("camera monitoring defaults and mode labels", () => {
  const parsed = monitoringFrom({ mode: "foaling", sensitivity: "high", threshold: 0.5, timezone: "America/Denver", schedule: { windows: [{ weekday: 1, start: "22:00", end: "05:00" }] } });
  assert.equal(parsed.mode, "foaling");
  assert.equal(parsed.sensitivity, "high");
  assert.equal(parsed.threshold, 0.5);
  assert.equal(parsed.timezone, "America/Denver");
  assert.equal(parsed.schedule === "always", false);
  assert.equal(modeLabel("vet_alert"), "Vet alert");
  assert.equal(monitoringFrom({}).mode, "watch");
});

test("camera monitoring GET does not treat a failed load as saved defaults", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/barn-watch/api.ts", import.meta.url), "utf8");
  const getter = source.slice(source.indexOf("export async function getCameraMonitoring"), source.indexOf("export async function saveCameraMonitoring"));
  assert.equal(getter.includes("status === 404"), false);
  assert.equal(getter.includes("monitoringFrom({})"), false);
  const page = readFileSync(new URL("../src/pages/BarnWatch.tsx", import.meta.url), "utf8");
  assert.equal(page.includes('?? "watch"'), false);
  assert.equal(page.includes('[camera.id, "watch"]'), false);
  const settings = readFileSync(new URL("../src/barn-watch/CameraSettings.tsx", import.meta.url), "utf8");
  assert.equal(settings.includes("DEFAULT_MONITORING"), false);
  assert.match(settings, /if \(!form\) return;/);
});

test("setup kit totals and pairing payloads parse", () => {
  const four = kitForCameraCount(4);
  assert.equal(four.lines[0]?.id, "box");
  assert.equal(four.lines[2]?.id, "switch-8");
  assert.equal(Number(four.total.toFixed(2)), Number((84.99 * 4 + 119.99 + 299).toFixed(2)));
  assert.equal(kitForCameraCount(9).lines[2]?.id, "switch-16");
  assert.equal(pairingCodeFrom({ code: "ab12cd", expiresAt: "2027-01-01T04:00:00.000Z" })?.code, "AB12CD");
  assert.equal(watchDevicesFrom([{ id: "box-1", name: "Barn box", hwInfo: {}, pairedAt: "2027-01-01T03:00:00.000Z", lastSeenAt: "2027-01-01T03:01:00.000Z", online: true }])[0]?.online, true);
  assert.equal(discoveredCamerasFrom([{ id: "d1", needsCredentials: true }])[0]?.needsCredentials, true);
});

test("token refresh runs before the 10 minute expiry", () => {
  const now = Date.parse("2027-01-01T03:00:00.000Z");
  const expires = "2027-01-01T03:10:00.000Z";
  assert.equal(tokenRefreshDelayMs(expires, now, undefined, () => 0), 9 * 60_000);
  assert.equal(tokenRefreshDelayMs(expires, now, undefined, () => 1), 9 * 60_000 + 30_000);
  assert.equal(tokenRefreshDelayMs("not-a-date", now, undefined, () => 0), 8 * 60_000);
  assert.equal(tokenRefreshDelayMs("2027-01-01T03:00:10.000Z", now, undefined, () => 0), 5_000);
  const first = tokenRefreshDelayMs(expires, now, undefined, () => 0.1);
  const second = tokenRefreshDelayMs(expires, now, undefined, () => 0.9);
  assert.notEqual(first, second);
});

test("watch invite lists, created invites, and alert prefs parse cleanly", () => {
  const list = watchInvitesFrom({
    viewers: [{ id: "v1", name: "Sam", email: "sam@example.test" }],
    invites: [{ id: "i1", email: "pat@example.test", status: "pending", link: "https://stayblz.test/barn-watch/invite/abcd1234" }],
  });
  assert.equal(list.viewers[0]?.name, "Sam");
  assert.equal(list.invites[0]?.email, "pat@example.test");
  assert.equal(list.invites[0]?.invitedUserId, "");
  const access = watchInvitesFrom({
    owner: { id: "o1", name: "Jason Berry", role: "owner" },
    managers: [{ id: "m1", displayName: "Melissa Klatt", role: "manager" }],
    viewers: [{ id: "v2", name: "Sam", sourceInviteId: "i9", acceptedAt: "2027-01-01T03:10:00.000Z" }],
    invites: [
      { id: "i9", name: "Sam", status: "accepted", acceptedUserId: "v2" },
      { id: "i8", name: "Pat", status: "pending" },
      { id: "i7", name: "Old", status: "revoked" },
    ],
  });
  assert.equal(access.owner?.name, "Jason Berry");
  assert.equal(access.managers[0]?.name, "Melissa Klatt");
  assert.equal(access.viewers[0]?.sourceInviteId, "i9");
  assert.equal(access.invites.some((row) => row.status === "revoked"), true);
  assert.equal(guestInviteReady({ name: "", email: "", phone: "" }), false);
  assert.equal(guestInviteReady({ name: "Pat", email: "", phone: "" }), true);
  assert.equal(guestInviteReady({ name: "", email: "pat@example.test", phone: "" }), true);
  assert.equal(guestInviteReady({ name: "Pat", email: "not-an-email", phone: "" }), false);
  assert.deepEqual(
    watchSearchPeopleFrom({
      people: [{ id: "g1", displayName: "Eduardo Araujo", username: null, handle: null, avatarUrl: "/api/avatars/g1/1", status: "none", canInvite: true, email: "hidden@example.test" }],
    }),
    [{ id: "g1", displayName: "Eduardo Araujo", handle: "", avatarUrl: "/api/avatars/g1/1", status: "none", canInvite: true }],
  );
  assert.deepEqual(
    watchInviteTargetsFrom({
      user: { id: "g1", displayName: "Eduardo Araujo", handle: null, avatarUrl: null },
      barns: [{ barnId: "b1", barnName: "Supreme Q Racing", role: "owner", status: "none", canInvite: true, inviteId: null }],
    }).barns[0]?.barnName,
    "Supreme Q Racing",
  );
  assert.equal(watchMemberInviteCreatedFrom({ id: "i3", userId: "g1", name: "Eduardo Araujo", status: "pending", emailSent: false, smsSent: false, notified: true, invitePath: "/barn-watch/invite/member/i3" })?.smsSent, false);
  assert.equal(watchMemberInvitePreviewFrom({ id: "i3", barnId: "b1", barnName: "Supreme Q Racing", inviterName: "Ada Owner", status: "pending" })?.barnName, "Supreme Q Racing");
  assert.deepEqual(watchInviteCreatedFrom({ id: "i2", copyableLink: "/barn-watch/invite/xyz", emailSent: false, smsSent: false }), {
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
  assert.deepEqual(watchAlertsFrom({}), {
    inApp: true,
    sms: true,
    email: true,
    call: true,
  });
  assert.deepEqual(watchOnCallFrom({ userIds: ["b", "a", "b"] }).userIds, ["b", "a"]);
  assert.deepEqual(moveId(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.equal(watchEventsFrom([{ id: "e1", cameraId: "c1", cameraName: "Foaling stall", type: "foaling", severity: "high", createdAt: "2027-01-01T08:00:00.000Z" }])[0]?.message, "Foaling alarm in Foaling stall");
  const restless = watchEventsFrom([{ id: "e2", cameraId: "c1", cameraName: "Foaling Stall 1", type: "restless", severity: "warning", at: "2027-01-01T13:12:00.000Z", timezone: "America/Denver", snapshotPath: "/api/barns/b1/watch-events/e2/snapshot.jpg" }])[0];
  assert.equal(restless?.timezone, "America/Denver");
  assert.equal(restless?.snapshotPath, "/api/barns/b1/watch-events/e2/snapshot.jpg");
  assert.equal(restless?.hasSnapshot, true);
  assert.equal(restless?.snapshotStatus, "");
  assert.equal(formatBarnTime("2027-01-01T13:12:00.000Z", "America/Denver"), "Jan 1, 6:12 AM");
  assert.equal(severityLabel("warning"), "Warning");
  const rolled = watchEventsFrom([{
    id: "e3",
    cameraId: "c1",
    cameraName: "Stall 1",
    type: "restless",
    severity: "warning",
    at: "2027-01-01T20:05:00.000Z",
    action: "normal",
    actionBy: "user-1",
    actionAt: "2027-01-01T20:10:00.000Z",
    suppressedReason: "quieted",
    rollupCount: 3,
    rollupSince: "2027-01-01T20:05:00.000Z",
    rollupParentId: "e2",
    rollupLabel: "x 3 since 13:05",
  }])[0];
  assert.equal(rolled?.action, "normal");
  assert.equal(rolled?.suppressedReason, "quieted");
  assert.equal(rolled?.rollupCount, 3);
});

test("alert labels, critical hiding, rollup, quiet reasons, and action copy", () => {
  assert.equal(eventTypeLabel("restless"), "Restless");
  assert.equal(eventTypeLabel("up_down"), "Up and down");
  assert.equal(eventTypeLabel("down_long"), "Down a long time");
  assert.equal(eventTypeLabel("foal_watch_offline"), "Camera stopped watching");
  assert.equal(eventTypeLabel("no_video"), "Camera stopped watching");
  assert.equal(eventTypeLabel("horse_not_visible"), "Horse not in view");
  assert.equal(eventHeading({ type: "horse_not_visible", cameraName: "Stall 1" }), "Horse not in view · Stall 1");
  assert.equal(eventHeading({ type: "horse_not_visible", cameraName: "Stall 1" }).toLowerCase().includes("down"), false);
  assert.equal(eventHeading({ type: "horse_not_visible", cameraName: "Stall 1" }).toLowerCase().includes("lying"), false);
  assert.equal(isCriticalAlert({ type: "horse_not_visible", severity: "info" }), false);
  assert.equal(eventHeading({ type: "restless", cameraName: "Stall 1" }), "Restless · Stall 1");
  assert.equal(
    eventHeading({ type: "down_long", cameraName: "Stall 2", title: "Stall 2: down_long during cleaning pause" }),
    "Down a long time · Stall 2 · during cleaning pause",
  );
  assert.equal(duringCleaningPause({ title: "Stall 2: down_long during cleaning pause" }), true);
  assert.equal(alertControlErrorMessage("barn_watch_pause_invalid", "x"), "Pause minutes must be 15, 30, or 60.");
  assert.equal(alertControlErrorMessage("barn_watch_alert_action_invalid", "x"), "Choose cleaning, normal, or real.");
  assert.equal(isCriticalAlert({ type: "restless", severity: "warning" }), false);
  assert.equal(isCriticalAlert({ type: "down_long", severity: "warning" }), true);
  assert.equal(isCriticalAlert({ type: "no_video", severity: "warning" }), true);
  assert.equal(isCriticalAlert({ type: "restless", severity: "critical" }), true);
  for (const type of ["foaling", "foaling_suspected", "mare_down_prolonged"] as const) {
    assert.equal(isCriticalAlert({ type, severity: "" }), true);
    assert.equal(isCriticalAlert({ type, severity: "normal" }), true);
    assert.equal(isCriticalAlert({ type, severity: "warning" }), true);
    const grouped = groupActiveAlerts([
      { id: `${type}-1`, cameraId: "stall-1", cameraName: "Stall 1", type, severity: "warning", acknowledged: false } as never,
      { id: "restless-1", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: false } as never,
    ]);
    assert.equal(grouped.critical.length, 1);
    assert.equal(grouped.critical[0]?.type, type);
    assert.equal(grouped.groups.length, 1);
    assert.equal(grouped.groups[0]?.type, "restless");
  }
  assert.equal(suppressedReasonLabel("paused"), "Paused for cleaning");
  assert.equal(suppressedReasonLabel("quieted"), "Quieted (normal movement)");
  assert.equal(suppressedReasonLabel("rolled_up"), "Grouped with earlier alert");
  assert.equal(suppressedReasonLabel("watch_mode"), "Just watch mode");
  assert.equal(rollupCopy({ rollupCount: 1, rollupSince: "", at: "2027-01-01T20:05:00.000Z", createdAt: "" }), "");
  assert.equal(rollupCopy({ rollupCount: 3, rollupSince: "2027-01-01T20:05:00.000Z", at: "", createdAt: "" }), `x 3 since ${fmtTime("2027-01-01T20:05:00.000Z")}`);
  assert.equal(pauseStripCopy("2027-01-01T20:45:00.000Z"), `Cleaning: alerts paused until ${fmtTime("2027-01-01T20:45:00.000Z")}`);
  assert.equal(
    actionFeedback("normal", { type: "restless", cameraName: "Stall 1" }, { quietUntil: "2027-01-01T21:15:00.000Z" }),
    `Quiet on Stall 1 restless until ${fmtTime("2027-01-01T21:15:00.000Z")}`,
  );
  assert.equal(
    actionFeedback("cleaning", { type: "restless", cameraName: "Stall 2" }, { pausedUntil: "2027-01-01T20:45:00.000Z" }),
    `Stall 2 paused until ${fmtTime("2027-01-01T20:45:00.000Z")}`,
  );
  assert.equal(clearAllCopy(2, 1), "2 cleared, 1 serious alert still needs you");
  assert.equal(clearAllCopy(2, 0), "2 cleared, 0 serious alerts still need you");
  assert.equal(clearAllCopy(1, 3), "1 cleared, 3 serious alerts still need you");
  const grouped = groupActiveAlerts([
    { id: "c1", cameraId: "stall-2", cameraName: "Stall 2", type: "down_long", severity: "critical", acknowledged: false } as never,
    { id: "a1", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: false } as never,
    { id: "a2", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: false } as never,
    { id: "a3", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: false } as never,
    { id: "a4", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: false } as never,
    { id: "acked", cameraId: "stall-1", cameraName: "Stall 1", type: "restless", severity: "warning", acknowledged: true } as never,
  ]);
  assert.equal(grouped.critical.length, 1);
  assert.equal(grouped.critical[0]?.id, "c1");
  assert.equal(grouped.groups.length, 1);
  assert.equal(grouped.groups[0]?.events.length, 4);
  assert.equal(alertGroupLabel(grouped.groups[0]!), "Stall 1 · Restless ×4");
  assert.equal(alarmsBarLabel(10), "10 alarms");
  assert.equal(alarmsBarLabel(1), "1 alarm");
  assert.equal(tileIdleLabel({ offscreen: true, waitingToPlay: false }), "Tap to view");
  assert.equal(tileIdleLabel({ offscreen: false, waitingToPlay: false }), null);
  assert.equal(cameraPauseFrom({ cameraId: "c1", pausedUntil: "2027-01-01T20:45:00.000Z", pausedBy: "u1" })?.pausedUntil, "2027-01-01T20:45:00.000Z");
  assert.equal(cameraPauseFrom({}), null);
  assert.equal(alertActionFrom({ eventId: "e1", action: "real", acknowledged: true })?.action, "real");
  assert.deepEqual(clearAllFrom({ cleared: ["a"], skippedCritical: ["b"], cameraId: null }), { cleared: ["a"], skippedCritical: ["b"], cameraId: null });
});

test("alert control client matches backend #628 paths, bodies, and 400 codes", async () => {
  const { readFileSync } = await import("node:fs");
  const api = readFileSync(new URL("../src/barn-watch/api.ts", import.meta.url), "utf8");
  assert.match(api, /\/api\/barn-watch\/\$\{encodeURIComponent\(barnId\)\}\/alerts\/\$\{encodeURIComponent\(eventId\)\}\/action/);
  assert.match(api, /pauseMinutes: pauseMinutes \?\? 30/);
  assert.match(api, /\/api\/barn-watch\/\$\{encodeURIComponent\(barnId\)\}\/alerts\/clear-all/);
  assert.match(api, /cameraId \? \{ cameraId \} : \{\}/);
  assert.match(api, /\/cameras\/\$\{encodeURIComponent\(cameraId\)\}\/pause/);
  assert.match(api, /\{ minutes \}/);
  const parsed = watchEventsFrom([{
    id: "e9",
    cameraId: "c1",
    cameraName: "Stall 2",
    type: "down_long",
    severity: "critical",
    title: "Stall 2: down_long during cleaning pause",
    action: "cleaning",
    actionBy: "user-1",
    actionAt: "2027-01-01T20:10:00.000Z",
    suppressedReason: null,
    rollupCount: 1,
    rollupSince: null,
    rollupParentId: null,
    rollupLabel: null,
  }])[0];
  assert.equal(parsed?.action, "cleaning");
  assert.equal(parsed?.actionBy, "user-1");
  assert.equal(parsed?.title, "Stall 2: down_long during cleaning pause");
  const quiet = watchEventsFrom([{ id: "e10", type: "restless", suppressedReason: "quieted", rollupCount: 2, rollupSince: "2027-01-01T20:05:00.000Z", rollupParentId: "e9", rollupLabel: "x 2 since 1:05 PM" }])[0];
  assert.equal(quiet?.suppressedReason, "quieted");
  assert.equal(quiet?.rollupParentId, "e9");
});

test("alert control UI hides new buttons on a 404 and keeps I've got it", async () => {
  const { readFileSync } = await import("node:fs");
  const banner = readFileSync(new URL("../src/barn-watch/ActiveAlertBanner.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/pages/BarnWatch.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../src/barn-watch/api.ts", import.meta.url), "utf8");
  assert.match(banner, /I've got it/);
  assert.match(banner, /alertControls \?/);
  assert.match(page, /barnWatchAlertControlsAvailable/);
  assert.match(api, /status === 404/);
  assert.match(api, /\/api\/barn-watch\//);
});

test("hls xhrSetup opens the tokenized proxy URL with a 2-arg call", () => {
  const origin = "https://stayblz.test";
  const playlist = "/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-1";
  const opened: { method: string; url: string; async: boolean }[] = [];
  const xhr = {
    open(method: string, url: string, asyncFlag: boolean) {
      opened.push({ method, url, async: asyncFlag });
    },
    withCredentials: false,
  } as unknown as XMLHttpRequest;
  const config = hlsAuthConfig(() => "tok-1", origin, () => playlist);
  config.xhrSetup(xhr, "https://stayblz.test/api/barns/b1/cameras/c1/hls/stream.m3u8");
  assert.equal(opened.length, 1);
  assert.equal(opened[0]?.method, "GET");
  assert.equal(opened[0]?.async, true);
  assert.equal(opened[0]?.url, "https://stayblz.test/api/barns/b1/cameras/c1/hls/stream.m3u8?t=tok-1");
  assert.equal(xhr.withCredentials, true);
});

test("hls fetchSetup rewrites playlist requests against a relative production playlist URL", async () => {
  const origin = "https://stayblz.test";
  const playlist = "/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-2";
  const context = { url: "https://stayblz.test/api/barns/b1/cameras/c1/hls/index.m3u8" };
  const request = hlsAuthConfig(() => "tok-2", origin, () => playlist).fetchSetup(context, { credentials: "same-origin" });
  assert.equal(request.url, "https://stayblz.test/api/barns/b1/cameras/c1/hls/index.m3u8?t=tok-2");
  assert.equal(context.url, request.url);
  assert.equal(request.credentials, "include");
});

test("Barn Watch live HLS stays about one second behind a short go2rtc playlist", () => {
  const config = hlsLivePlaybackConfig();
  assert.equal(config.lowLatencyMode, false);
  assert.equal(config.preferManagedMediaSource, true);
  assert.equal(config.liveSyncDurationCount, 2);
  assert.equal("liveSyncDuration" in config, false);
  assert.equal(config.maxLiveSyncPlaybackRate, 1.05);
  assert.equal(config.backBufferLength, 10);
  assert.equal(config.fragLoadingTimeOut, 30_000);
  assert.equal(config.manifestLoadingTimeOut, 20_000);
  assert.equal(config.levelLoadingTimeOut, 20_000);
  assert.equal(config.fragLoadingMaxRetry, 6);
  assert.equal(config.manifestLoadingMaxRetry, 4);
  assert.equal(config.levelLoadingMaxRetry, 6);
  const policy = hlsCellularLoadPolicy();
  assert.equal(policy.default.maxLoadTimeMs, 30_000);
  assert.equal(policy.default.timeoutRetry.maxNumRetry, 6);
  assert.equal(bufferedAheadSeconds({ length: 0, end: () => 0 }, 0), 0);
  assert.equal(bufferedAheadSeconds({ length: 1, end: () => 2.4 }, 0.9), 1.5);
});

test("a dead camera session restarts from a fresh master playlist", () => {
  assert.equal(hlsSessionRestart("levelLoadError", 404), true);
  assert.equal(hlsSessionRestart("levelLoadTimeOut"), true);
  assert.equal(hlsSessionRestart("levelLoadError", 410), true);
  assert.equal(hlsSessionRestart("fragLoadError", 500), false);
});

test("fatal manifest network errors reload the playlist instead of startLoad", () => {
  assert.equal(hlsFatalNetworkRecovery("manifestLoadError", false), "reload-source");
  assert.equal(hlsFatalNetworkRecovery("manifestLoadTimeOut", false), "reload-source");
  assert.equal(hlsFatalNetworkRecovery("levelLoadError", true), "reload-source");
  assert.equal(hlsFatalNetworkRecovery("fragLoadError", false), "reload-source");
  assert.equal(hlsFatalNetworkRecovery("fragLoadError", true), "start-load");
});

test("reconnect uses jittered exponential backoff and keeps retrying", () => {
  const mid = () => 0.5;
  assert.equal(reconnectDelayMs(1, mid), 1000);
  assert.equal(reconnectDelayMs(2, mid), 2000);
  assert.equal(reconnectDelayMs(3, mid), 4000);
  assert.equal(reconnectDelayMs(4, mid), 8000);
  assert.equal(reconnectDelayMs(8, mid), 8000);
  assert.equal(reconnectDelayMs(1, () => 0), 750);
  assert.equal(reconnectDelayMs(1, () => 1), 1250);
  assert.ok(reconnectDelayMs(1, () => 0) >= 750 && reconnectDelayMs(1, () => 1) <= 1250);
  assert.ok(reconnectDelayMs(20, () => 1) <= 10_000);
  assert.equal(shouldGiveUpReconnect(3), false);
  assert.equal(shouldGiveUpReconnect(4), false);
  assert.equal(shouldGiveUpReconnect(40), false);
});

test("backoff resets only after sustained advancing playback", () => {
  assert.equal(shouldResetBackoff(0, 20_000), false);
  assert.equal(shouldResetBackoff(1_000, 5_999), false);
  assert.equal(shouldResetBackoff(1_000, 6_000), true);
});

test("a still-valid token is reused until 401, 403, or near expiry", () => {
  const later = "2027-01-01T04:10:00.000Z";
  const now = Date.parse("2027-01-01T04:00:00.000Z");
  assert.equal(shouldMintPlaybackToken({ token: "tok", expiresAt: later, now }), false);
  assert.equal(shouldMintPlaybackToken({ token: "", expiresAt: later, now }), true);
  assert.equal(shouldMintPlaybackToken({ token: "tok", expiresAt: later, status: 500, now }), false);
  assert.equal(shouldMintPlaybackToken({ token: "tok", expiresAt: later, status: 401, now }), true);
  assert.equal(shouldMintPlaybackToken({ token: "tok", expiresAt: later, status: 403, now }), true);
  assert.equal(shouldMintPlaybackToken({ token: "tok", expiresAt: "2027-01-01T04:00:30.000Z", now }), true);
});

test("a 429 cooldown stays on that camera tile and honors Retry-After", () => {
  resetTokenFetchGate(1_000);
  assert.equal(noteTokenRateLimit(12, 1_000, "b1", "c1"), 12_000);
  assert.equal(tokenGateCooldownRemainingMs(5_000, "b1", "c1"), 8_000);
  assert.equal(tokenGateCooldownRemainingMs(5_000, "b1", "c2"), 0);
  resetTokenFetchGate(1_000);
  assert.equal(noteTokenRateLimit(0, 1_000, "b1", "c1"), 8_000);
  assert.equal(tokenGateCooldownRemainingMs(1_000, "b1", "c2"), 0);
  resetTokenFetchGate(0);
});

test("token fetches for one camera are de-duplicated and 429 starts the shared cooldown", async () => {
  resetTokenFetchGate(0);
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { token: "tok", expiresAt: "2027-01-01T04:10:00.000Z", playbackPath: "" };
  };
  const [a, b] = await Promise.all([
    fetchCameraTokenGated("b1", "c1", undefined, fetcher),
    fetchCameraTokenGated("b1", "c1", undefined, fetcher),
  ]);
  assert.equal(calls, 1);
  assert.equal(a.token, "tok");
  assert.equal(b.token, "tok");

  resetTokenFetchGate(0);
  await assert.rejects(
    () =>
      fetchCameraTokenGated("b1", "c2", undefined, async () => {
        throw new ApiError(429, "busy", "rate_limited", 12);
      }),
    (error: unknown) => error instanceof ApiError && error.status === 429,
  );
  assert.ok(tokenGateCooldownRemainingMs(Date.now(), "b1", "c2") >= 11_000);
  assert.equal(tokenGateCooldownRemainingMs(Date.now(), "b1", "c1"), 0);
  resetTokenFetchGate(0);
});

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
}

test("16 tiles facing a 503 token endpoint stay at or under 20 fetches in any 60s window", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  resetTokenFetchGate(0);
  const fetchAt: number[] = [];
  const fetcher = async () => {
    fetchAt.push(Date.now());
    throw new ApiError(503, "restarting", "server_unavailable", 15);
  };
  const tiles = Array.from({ length: 16 }, (_, index) => {
    const cameraId = `cam-${index}`;
    return (async () => {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        try {
          await fetchCameraTokenGated("barn-1", cameraId, undefined, fetcher);
        } catch {
          await new Promise((resolve) => setTimeout(resolve, reconnectDelayMs(attempt + 1, () => 0.5)));
        }
      }
    })();
  });
  for (let elapsed = 0; elapsed <= 90_000; elapsed += 250) {
    mock.timers.tick(250);
    await flushMicrotasks();
    let maxInWindow = 0;
    for (const start of fetchAt) {
      const count = fetchAt.filter((at) => at >= start && at < start + 60_000).length;
      if (count > maxInWindow) maxInWindow = count;
    }
    assert.ok(maxInWindow <= 20, `window starting ${fetchAt[0]} had ${maxInWindow} fetches`);
    assert.ok(tokenFetchesInWindow(Date.now()) <= 20);
  }
  await Promise.race([Promise.allSettled(tiles), Promise.resolve()]);
  mock.timers.reset();
  resetTokenFetchGate(0);
  assert.ok(fetchAt.length > 20, `expected retries after the first wave, got ${fetchAt.length}`);
  assert.ok(fetchAt.some((at) => at >= 60_000), "expected the budget to release fetches after 60s");
});

test("a failed scheduled refresh with a valid token keeps the player from recovering", async () => {
  resetTokenFetchGate(0);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  assert.equal(tokenStillValid(expiresAt), true);
  const result = await runScheduledTokenRefresh({
    barnId: "barn-1",
    cameraId: "cam-1",
    expiresAt,
    random: () => 0.5,
    fetcher: async () => {
      throw new ApiError(429, "busy", "rate_limited", 12);
    },
  });
  assert.equal(result.action, "retry");
  if (result.action === "retry") {
    // Retry-After is 12s from the 429. The returned delay is the remainder, so a few
    // milliseconds of elapsed time can put it just under 12_000.
    assert.ok(result.delayMs > 10_000);
    assert.ok(result.delayMs <= 12_000);
  }
  resetTokenFetchGate(0);
  const expired = await runScheduledTokenRefresh({
    barnId: "barn-1",
    cameraId: "cam-2",
    expiresAt: new Date(Date.now() - 1_000).toISOString(),
    fetcher: async () => {
      throw new ApiError(503, "restarting");
    },
  });
  assert.equal(expired.action, "recover");
  resetTokenFetchGate(0);
});

test("16 failing tiles stay well under 30 token requests per minute", () => {
  const reused = tokenFetchesForFailingTiles({
    tiles: 16,
    durationMs: 60_000,
    reuseValidToken: true,
    retryDelayMs: (attempt) => reconnectDelayMs(attempt, () => 0.5),
  });
  const reminted = tokenFetchesForFailingTiles({
    tiles: 16,
    durationMs: 60_000,
    reuseValidToken: false,
    retryDelayMs: (attempt) => reconnectDelayMs(attempt, () => 0.5),
  });
  assert.equal(reused, 16);
  assert.ok(reused < 30);
  assert.ok(reminted > 30);
});

test("a stuck camera recovers after stalls, fatal errors, or failed playlist responses", () => {
  assert.equal(playbackHasStalled(1_000, 9_999), false);
  assert.equal(playbackHasStalled(1_000, 10_000), true);
  assert.equal(framesAreFrozen(1_000, 5_999), false);
  assert.equal(framesAreFrozen(1_000, 6_000), true);
  assert.equal(showBufferingDot(1_999), false);
  assert.equal(showBufferingDot(2_000), true);
  assert.equal(showBufferingDot(5_000), false);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "bufferStalledError", stallCount: 2 }), false);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "bufferStalledError", stallCount: 3 }), false);
  assert.equal(hlsErrorNeedsRecovery({ fatal: true, details: "manifestLoadError", stallCount: 0 }), true);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "fragLoadError", status: 401, stallCount: 0 }), true);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "fragLoadError", status: 403, stallCount: 0 }), true);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "levelLoadError", status: 404, stallCount: 0 }), true);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "fragLoadError", status: 429, stallCount: 0 }), false);
  assert.equal(hlsErrorNeedsRecovery({ fatal: false, details: "fragLoadError", status: 503, stallCount: 0 }), true);
  assert.equal(feedInterrupted(1_000, 60_999), false);
  assert.equal(feedInterrupted(1_000, 61_000), true);
});

test("recovery waits, then soft-recovers, then rebuilds", () => {
  assert.equal(nextRecoveryAction({ stalledMs: 8_999, softRecoverTried: false, rebuilding: false }), "wait");
  assert.equal(nextRecoveryAction({ stalledMs: 9_000, softRecoverTried: false, rebuilding: false }), "soft-recover");
  assert.equal(nextRecoveryAction({ stalledMs: 9_000, softRecoverTried: true, rebuilding: false }), "rebuild");
  assert.equal(nextRecoveryAction({ stalledMs: 12_000, softRecoverTried: true, rebuilding: true }), "wait");
  assert.equal(liveEdgeSeekTarget(12.5), 12.5);
  assert.equal(liveEdgeSeekTarget(null), null);
  assert.equal(shouldRestartAfterResume({ lastAdvanceAt: 1_000, now: 2_000, advancing: true }), false);
  assert.equal(shouldRestartAfterResume({ lastAdvanceAt: 1_000, now: 7_000, advancing: false }), false);
  assert.equal(shouldRestartAfterResume({ lastAdvanceAt: 1_000, now: 10_000, advancing: false }), true);
  assert.equal(resumeClockAfterHidden(12_000), 12_000);
});

test("status chip keeps the last frame and names buffering, reconnecting, and frozen stalls", () => {
  assert.equal(
    playerStatusChip({ health: "live", rebuilding: false, frozenMs: 1_000, interrupted: false, connecting: false }),
    null,
  );
  assert.equal(
    playerStatusChip({ health: "live", rebuilding: false, frozenMs: 3_000, interrupted: false, connecting: false }),
    null,
  );
  assert.equal(
    playerStatusChip({ health: "buffering", rebuilding: false, frozenMs: 6_000, interrupted: false, connecting: false }),
    "Buffering…",
  );
  assert.equal(
    playerStatusChip({ health: "reconnecting", rebuilding: true, frozenMs: 9_000, interrupted: false, connecting: false }),
    "Reconnecting…",
  );
  assert.equal(
    playerStatusChip({ health: "interrupted", rebuilding: false, frozenMs: 60_000, interrupted: true, connecting: false }),
    "Feed interrupted",
  );
});

test("1s stalls every 2s keep LIVE and never rebuild", () => {
  const live = { status: "live" as const, isTest: false };
  let lastAdvanceAt = 0;
  let reloads = 0;
  for (let cycle = 0; cycle < 4; cycle += 1) {
    const stallStart = cycle * 2_000;
    lastAdvanceAt = stallStart;
    for (const frozenMs of [0, 500, 1_000]) {
      const now = stallStart + frozenMs;
      assert.equal(playbackHasStalled(lastAdvanceAt, now), false);
      assert.equal(nextRecoveryAction({ stalledMs: now - lastAdvanceAt, softRecoverTried: false, rebuilding: false }), "wait");
      assert.equal(
        stallDisplayHealth({ frozenMs, rebuilding: false, interrupted: false, live: true }),
        "live",
      );
      assert.equal(playbackBadge(live, "live"), "LIVE");
      assert.equal(
        playerStatusChip({ health: "live", rebuilding: false, frozenMs, interrupted: false, connecting: false }),
        null,
      );
    }
    lastAdvanceAt = stallStart + 1_000;
  }
  assert.equal(reloads, 0);
});

test("LIVE shows only while frames are advancing", () => {
  const live = { status: "live" as const, isTest: false };
  assert.equal(playbackBadge(live, "live"), "LIVE");
  assert.equal(playbackBadge(live, "reconnecting"), "Reconnecting…");
  assert.equal(playbackBadge(live, "buffering"), "Buffering…");
  assert.equal(playbackBadge(live, "interrupted"), "Feed interrupted");
  assert.equal(playbackBadge(live, "idle"), "Reconnecting…");
  assert.equal(cameraBadge(live), "LIVE");
  assert.equal(tileIdleLabel({ offscreen: true, waitingToPlay: false }), "Tap to view");
  assert.equal(tileIdleLabel({ offscreen: false, waitingToPlay: false, thumbnails: true, snapshotShowing: true }), "Thumbnail");
  assert.equal(tileStatusBadge(live, { stream: false, health: "idle", idleLabel: "Thumbnail" }), "Thumbnail");
  assert.equal(tileStatusBadge(live, { stream: true, health: "live", idleLabel: null }), "LIVE");
  assert.equal(tileStatusBadge(live, { stream: true, health: "buffering", idleLabel: null }), "Buffering…");
  assert.equal(tileStatusBadge(live, { stream: true, health: "reconnecting", idleLabel: null }), "Reconnecting…");
  assert.equal(tileStatusBadge(live, { stream: true, health: "interrupted", idleLabel: null }), "Feed interrupted");
  assert.equal(tileStatusBadge(live, { stream: false, health: "idle", idleLabel: null }), "Tap to view");
});

test("alert snapshot status stays backward compatible and caches one fetch per event", async () => {
  const available = watchEventsFrom([{
    id: "snap-1",
    cameraId: "c1",
    cameraName: "Foaling stall",
    type: "restless",
    hasSnapshot: true,
    snapshotStatus: "available",
    snapshotPath: "/api/barns/b1/watch-events/snap-1/snapshot.jpg",
    snapshotUrl: "/api/barns/b1/watch-events/snap-1/snapshot.jpg",
  }])[0]!;
  assert.equal(available.snapshotStatus, "available");
  assert.equal(eventSnapshotView(available), "image");
  assert.equal(eventSnapshotPath("b1", available), "/api/barns/b1/watch-events/snap-1/snapshot.jpg");

  const offline = watchEventsFrom([{
    id: "snap-2",
    cameraId: "c1",
    type: "no_video",
    hasSnapshot: false,
    snapshotStatus: "offline",
    snapshotPath: null,
    snapshotUrl: null,
  }])[0]!;
  assert.equal(offline.snapshotStatus, "offline");
  assert.equal(offline.hasSnapshot, false);
  assert.equal(eventSnapshotView(offline), "offline");

  const none = watchEventsFrom([{
    id: "snap-3",
    cameraId: "c1",
    type: "restless",
    hasSnapshot: false,
    snapshotStatus: "none",
    snapshotPath: null,
    snapshotUrl: null,
  }])[0]!;
  assert.equal(eventSnapshotView(none), "none");

  const legacy = watchEventsFrom([{
    id: "snap-4",
    cameraId: "c1",
    type: "restless",
    snapshotPath: "/api/barns/b1/watch-events/snap-4/snapshot.jpg",
  }])[0]!;
  assert.equal(legacy.snapshotStatus, "");
  assert.equal(legacy.hasSnapshot, true);
  assert.equal(eventSnapshotView(legacy), "image");

  const legacyEmpty = watchEventsFrom([{ id: "snap-5", cameraId: "c1", type: "restless" }])[0]!;
  assert.equal(legacyEmpty.snapshotStatus, "");
  assert.equal(eventSnapshotView(legacyEmpty), "none");

  const noneWins = watchEventsFrom([{
    id: "snap-6",
    cameraId: "c1",
    type: "restless",
    hasSnapshot: false,
    snapshotStatus: "none",
    snapshotPath: null,
    snapshotUrl: null,
  }])[0]!;
  assert.equal(eventSnapshotView(noneWins), "none");
  assert.equal(
    eventSnapshotPath("b1", available),
    "/api/barns/b1/watch-events/snap-1/snapshot.jpg",
  );

  resetWatchSnapshotCache();
  let fetches = 0;
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetches += 1;
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }), { status: 200, headers: { "Content-Type": "image/jpeg" } });
  }) as typeof fetch;
  try {
    const path = "/api/barns/b1/watch-events/snap-1/snapshot.jpg";
    const first = await watchSnapshotBlob("b1", "snap-1", path);
    const second = await watchSnapshotBlob("b1", "snap-1", path);
    assert.equal(fetches, 1);
    assert.equal(first, second);
    await watchSnapshotBlob("b1", "snap-2", "/api/barns/b1/watch-events/snap-2/snapshot.jpg");
    assert.equal(fetches, 2);
  } finally {
    globalThis.fetch = original;
    resetWatchSnapshotCache();
  }
});
