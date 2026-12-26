import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/api.ts";
import {
  aiStateLabel,
  bytesToBase64,
  cameraError,
  cameraStatusLabel,
  cameraWriteFromDraft,
  camerasTabFromSearch,
  channelSummary,
  clampPollSeconds,
  emptyCameraDraft,
  formatWatchHour,
  isSparePhone,
  isUrgentUnacked,
  urgentUnackedEvents,
  watchWindowLabel,
} from "../src/reproduction/cameras.ts";
import type { CameraEvent } from "../src/reproduction/cameraTypes.ts";

const event = (partial: Partial<CameraEvent>): CameraEvent => ({
  id: "event-1",
  cameraId: "cam-1",
  mareId: "mare-1",
  mareName: "Silver Mare",
  eventType: "active_foaling",
  severity: "critical",
  aiState: "active_foaling",
  confidence: 0.96,
  summary: "Silver Mare is foaling now.",
  indicators: ["foal_visible"],
  frameUrl: null,
  alertDispatched: true,
  alertRecipientsNotified: 3,
  alertChannels: { push: { sent: 3 }, sms: { sent: 2 } },
  acknowledgedBy: null,
  acknowledgedAt: null,
  headingToBarn: null,
  createdAt: "2026-12-26T08:00:00.000Z",
  ...partial,
});

test("watch hours read as barn clock times", () => {
  assert.equal(formatWatchHour(20), "8:00 PM");
  assert.equal(formatWatchHour(6), "6:00 AM");
  assert.equal(formatWatchHour(0), "12:00 AM");
  assert.equal(watchWindowLabel(20, 6), "8:00 PM – 6:00 AM MT");
});

test("AI and camera status labels stay in plain barn language", () => {
  assert.equal(aiStateLabel("calm_standing"), "Calm standing");
  assert.equal(aiStateLabel("obstructed_or_dark"), "Obstructed/Dark");
  assert.equal(aiStateLabel(null), "No reading yet");
  assert.equal(cameraStatusLabel("watching"), "Watching");
  assert.equal(cameraStatusLabel("error"), "Offline");
});

test("urgent unacknowledged foaling events stay on the banner", () => {
  assert.equal(isUrgentUnacked(event({})), true);
  assert.equal(isUrgentUnacked(event({ severity: "watch" })), false);
  assert.equal(isUrgentUnacked(event({ acknowledgedAt: "2026-12-26T08:02:00.000Z" })), false);
  assert.equal(urgentUnackedEvents([event({}), event({ id: "event-2", severity: "info" })]).length, 1);
});

test("camera deep links open Foaling Watch", () => {
  assert.equal(camerasTabFromSearch(new URLSearchParams("tab=cameras")), true);
  assert.equal(camerasTabFromSearch(new URLSearchParams("tab=foaling-watch")), true);
  assert.equal(camerasTabFromSearch(new URLSearchParams("camera=cam-1&event=event-1")), true);
  assert.equal(camerasTabFromSearch(new URLSearchParams("tab=frozen")), false);
});

test("spare phone drafts upload frames and skip camera logins", () => {
  const draft = emptyCameraDraft("spare_phone");
  draft.name = "Spare phone stall cam";
  draft.mareId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  draft.host = "192.168.1.9";
  const body = cameraWriteFromDraft(draft);
  assert.equal(body.brand, "spare_phone");
  assert.equal(body.streamProtocol, "device_upload");
  assert.equal(body.host, undefined);
  assert.equal(isSparePhone({ brand: "spare_phone" }), true);
});

test("Reolink drafts send the barn IP and overnight defaults", () => {
  const draft = emptyCameraDraft("reolink");
  draft.name = "North stall";
  draft.stallLabel = "Stall 1";
  draft.mareId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  draft.host = "192.168.10.21";
  draft.username = "barn";
  draft.password = "secret-pass";
  const body = cameraWriteFromDraft(draft);
  assert.equal(body.host, "192.168.10.21");
  assert.equal(body.username, "barn");
  assert.equal(body.watchStartHour, 20);
  assert.equal(body.watchEndHour, 6);
  assert.equal(body.timezone, "America/Denver");
  assert.equal(body.alertAllTeam, true);
});

test("masked camera links are not written back on edit", () => {
  const draft = emptyCameraDraft("generic_rtsp");
  draft.useDirectUrl = true;
  draft.streamUrl = "rtsp://***:***@192.168.10.21:554/stream";
  const body = cameraWriteFromDraft(draft);
  assert.equal(body.streamUrl, undefined);
});

test("poll interval stays inside the camera watch range", () => {
  assert.equal(clampPollSeconds(5), 15);
  assert.equal(clampPollSeconds(45), 45);
  assert.equal(clampPollSeconds(900), 600);
});

test("connection failures include plain-English troubleshooting", () => {
  const error = new ApiError(502, "The camera timed out.", "camera_unreachable", 0, {
    troubleshooting: "Confirm the camera is powered and on the barn network.",
  });
  assert.match(cameraError(error), /camera is powered/);
});

test("alert channel summaries list the routes that fired", () => {
  assert.equal(channelSummary({ push: { sent: 2 }, email: { sent: 0 }, sms: true }), "push, sms");
});

test("frame bytes encode as base64 for spare-phone uploads", () => {
  assert.equal(bytesToBase64(new Uint8Array([0xff, 0xd8, 0xff])), "/9j/");
});
