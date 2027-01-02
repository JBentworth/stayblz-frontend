import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TV_ACK_COPY,
  criticalAlarms,
  readMutedPreference,
  shouldPlayAlarmSound,
  tvDashboardActions,
  tvHasAcknowledgeControl,
  warningAlarms,
  writeMutedPreference,
} from "../src/barn-watch/tv/alarms.ts";
import {
  TV_APPROVE_EXPIRED_COPY,
  approveErrorMessage,
  barnIdFromPlaybackPath,
  cameraIdFromPlaybackPath,
  claimApprovedFrom,
  marePanelHidden,
  ownerPairingsFrom,
  pairingCreatedFrom,
  snapshotFrom,
  tvCameraTokenPath,
} from "../src/barn-watch/tv/parse.ts";
import { healthChip } from "../src/barn-watch/tv/clock.ts";
import { pairTvListShouldPoll, TV_PAIR_LIST_POLL_MS } from "../src/barn-watch/tv/pairList.ts";
import { emptyPairingState, PAIRING_INSTRUCTION, reducePairing, shouldPollClaim } from "../src/barn-watch/tv/pairing.ts";
import { requestScreenWakeLock, wakeLockIsHeld } from "../src/barn-watch/tv/wakeLock.ts";
import type { TvAlert } from "../src/barn-watch/tv/types.ts";

const pairing = {
  pairingId: "11111111-1111-4111-8111-111111111111",
  code: "K7M4QX",
  displayCode: "K7M-4QX",
  claimSecret: "claim-secret",
  expiresAt: "2028-01-01T21:00:00.000Z",
  interval: 3,
};

function alert(partial: Partial<TvAlert> & Pick<TvAlert, "id">): TvAlert {
  return {
    cameraId: "foalingstall1",
    cameraName: "Stall 1",
    type: "foaling",
    severity: "critical",
    level: "critical",
    foalingGrade: true,
    at: "2027-01-01T09:14:00.000Z",
    ...partial,
  };
}

test("pairing parsers match the backend TV payloads", () => {
  assert.deepEqual(pairingCreatedFrom(pairing), pairing);
  assert.equal(pairingCreatedFrom({ code: "K7M4QX" }), null);
  assert.deepEqual(
    claimApprovedFrom({
      status: "approved",
      barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
    }),
    {
      status: "approved",
      barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
    },
  );
  assert.equal(barnIdFromPlaybackPath("/api/barns/barn-1/cameras/cam-1/hls/index.m3u8?t=abc"), "barn-1");
  assert.equal(cameraIdFromPlaybackPath("/api/barns/barn-1/cameras/stall.1/hls/index.m3u8?t=abc"), "stall.1");
  assert.equal(tvCameraTokenPath("stall.1"), "/api/tv/barn-watch/cameras/stall.1/token");
  assert.deepEqual(
    ownerPairingsFrom({ pairings: [{ id: "p1", name: "House TV", createdAt: "2027-01-01T20:00:00.000Z", expiresAt: "2027-01-01T20:10:00.000Z" }] }),
    [{ id: "p1", name: "House TV", createdAt: "2027-01-01T20:00:00.000Z", expiresAt: "2027-01-01T20:10:00.000Z" }],
  );
});

test("snapshot parser keeps saved camera mode and foaling-grade alarms", () => {
  const snapshot = snapshotFrom({
    serverTime: "2027-01-01T20:00:00.000Z",
    timezone: "America/Denver",
    barn: { name: "Supreme Q Racing" },
    display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
    cameras: [
      {
        id: "foalingstall1",
        name: "Stall 1",
        mode: "foaling",
        status: "live",
        hasMain: true,
        hasSnapshot: true,
        isTest: false,
        mare: { name: "Truge", dueDate: "2027-01-24", daysUntilDue: 23 },
        health: { lastHeartbeatAt: "2027-01-01T20:00:00.000Z", videoOk: true, stale: false, outage: false },
      },
      {
        id: "foalingstall2",
        name: "Stall 2",
        mode: "watch",
        status: "live",
        hasMain: false,
        hasSnapshot: true,
        isTest: false,
        mare: null,
        health: { lastHeartbeatAt: null, videoOk: true, stale: false, outage: false },
      },
    ],
    mare: { name: "Truge", dueDate: "2027-01-24", daysUntilDue: 23 },
    alerts: [
      {
        id: "a1",
        cameraId: "foalingstall1",
        cameraName: "Stall 1",
        type: "foaling",
        severity: "critical",
        level: "critical",
        foalingGrade: true,
        at: "2027-01-01T09:14:00.000Z",
      },
    ],
    recent: [],
    partial: [],
  });
  assert.equal(snapshot?.cameras[0]?.mode, "foaling");
  assert.equal(snapshot?.cameras[1]?.mode, "watch");
  assert.equal(snapshot?.alerts[0]?.foalingGrade, true);
  assert.equal(snapshotFrom({ cameras: [] }), null);
  const dotted = snapshotFrom({
    serverTime: "2027-01-01T20:00:00.000Z",
    timezone: "America/Denver",
    barn: { name: "Supreme Q Racing" },
    display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
    cameras: [
      {
        id: "stall.1",
        name: "Stall 1",
        mode: "foaling",
        status: "live",
        hasMain: true,
        hasSnapshot: false,
        isTest: false,
        mare: null,
        health: { lastHeartbeatAt: null, videoOk: true, stale: false, outage: false },
      },
    ],
    mare: null,
    alerts: [],
    recent: [],
    partial: ["mare"],
  });
  assert.equal(dotted?.cameras[0]?.id, "stall.1");
  assert.deepEqual(dotted?.partial, ["mare"]);
  assert.equal(marePanelHidden(dotted?.partial), true);
  assert.equal(marePanelHidden([]), false);
});

test("approve failures tell the owner to check the TV for a new code", () => {
  assert.equal(approveErrorMessage({ status: 400, code: "barn_watch_tv_code_invalid", message: "That pairing code is not valid." }), TV_APPROVE_EXPIRED_COPY);
  assert.equal(TV_APPROVE_EXPIRED_COPY, "That code expired, check the TV for a new one");
});

test("pairing state machine waits, expires, regenerates, and stores approval", () => {
  let state = emptyPairingState();
  state = reducePairing(state, { type: "request" });
  assert.equal(state.phase, "requesting");
  state = reducePairing(state, { type: "created", pairing });
  assert.equal(state.phase, "waiting");
  assert.equal(state.displayCode, "K7M-4QX");
  assert.equal(shouldPollClaim(state, Date.parse("2028-01-01T20:50:00.000Z")), true);
  state = reducePairing(state, { type: "pending" });
  assert.equal(state.phase, "waiting");
  state = reducePairing(state, { type: "tick", now: Date.parse("2028-01-01T21:00:00.000Z") });
  assert.equal(state.phase, "expired");
  assert.equal(shouldPollClaim(state), false);
  state = reducePairing(state, { type: "retry" });
  assert.equal(state.phase, "requesting");
  state = reducePairing(state, { type: "created", pairing: { ...pairing, expiresAt: "2028-01-01T22:00:00.000Z" } });
  state = reducePairing(state, {
    type: "approved",
    barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    displayName: "House TV",
    expiresAt: "2027-03-02T20:00:00.000Z",
  });
  assert.equal(state.phase, "approved");
  assert.equal(state.claimSecret, "");
  assert.equal(PAIRING_INSTRUCTION, "On your phone, open Stayblz, then Barn Watch, then Pair a TV, and enter this code");
  state = reducePairing(state, { type: "session_invalid" });
  assert.equal(state.phase, "requesting");
});

test("alarm sound plays only for foaling-grade critical alarms and respects mute", () => {
  const critical = alert({ id: "c1" });
  const warning = alert({ id: "w1", type: "restless", severity: "warning", level: "warning", foalingGrade: false });
  const watchCritical = alert({
    id: "s2",
    cameraId: "foalingstall2",
    cameraName: "Stall 2",
    foalingGrade: false,
    level: "critical",
  });
  assert.equal(shouldPlayAlarmSound({ alerts: [critical], muted: false, unlocked: true }), true);
  assert.equal(shouldPlayAlarmSound({ alerts: [critical], muted: true, unlocked: true }), false);
  assert.equal(shouldPlayAlarmSound({ alerts: [critical], muted: false, unlocked: false }), false);
  assert.equal(shouldPlayAlarmSound({ alerts: [warning], muted: false, unlocked: true }), false);
  assert.equal(shouldPlayAlarmSound({ alerts: [watchCritical], muted: false, unlocked: true }), false);
  assert.deepEqual(criticalAlarms([critical, warning, watchCritical]).map((row) => row.id), ["c1"]);
  assert.deepEqual(warningAlarms([critical, warning, watchCritical]).map((row) => row.id), ["w1", "s2"]);
});

test("mute preference is remembered", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  assert.equal(readMutedPreference(storage), false);
  writeMutedPreference(true, storage);
  assert.equal(readMutedPreference(storage), true);
  writeMutedPreference(false, storage);
  assert.equal(readMutedPreference(storage), false);
});

test("pairing claim secrets are not written to localStorage helpers", async () => {
  const storage = await import("../src/barn-watch/tv/storage.ts");
  assert.equal("writeStoredPairing" in storage, false);
  assert.equal("readStoredPairing" in storage, false);
});

test("wake lock helper holds the screen when the browser supports it", async () => {
  const sentinel = { released: false } as WakeLockSentinel;
  const held = await requestScreenWakeLock({
    request: async (type) => {
      assert.equal(type, "screen");
      return sentinel;
    },
  });
  assert.equal(held, sentinel);
  assert.equal(wakeLockIsHeld(held), true);
  assert.equal(wakeLockIsHeld({ released: true } as WakeLockSentinel), false);
  assert.equal(await requestScreenWakeLock(undefined), null);
});

test("a watch camera stays Live when the watchdog heartbeat is off", () => {
  assert.equal(
    healthChip({
      status: "live",
      health: { stale: true, outage: false, videoOk: null },
    }),
    "Live",
  );
  assert.equal(
    healthChip({
      status: "offline",
      health: { stale: false, outage: false, videoOk: null },
    }),
    "Offline",
  );
  assert.equal(healthChip({ status: "test" }), "Test feed");
});

test("the Pair a TV list polls every 3 seconds only while the dialog is open", () => {
  assert.equal(TV_PAIR_LIST_POLL_MS, 3000);
  assert.equal(pairTvListShouldPoll(true), true);
  assert.equal(pairTvListShouldPoll(false), false);
});

test("TV dashboard is read-only and has no acknowledge controls", () => {
  assert.deepEqual([...tvDashboardActions()], ["unlock-sound", "mute", "fullscreen"]);
  assert.equal(tvHasAcknowledgeControl(["Mute alarm", "Full screen", TV_ACK_COPY]), false);
  assert.equal(tvHasAcknowledgeControl(["Acknowledge", "False alarm"]), true);
  assert.equal(TV_ACK_COPY, "Acknowledge on your phone");
});
