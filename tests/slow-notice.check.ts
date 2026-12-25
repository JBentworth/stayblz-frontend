import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";

let online = true;

before(() => {
  const win = globalThis as typeof globalThis & {
    addEventListener: (type: string, listener: () => void) => void;
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
  };
  Object.defineProperty(globalThis, "window", { value: win, configurable: true });
  Object.defineProperty(globalThis, "document", { value: { visibilityState: "visible" }, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    get: () => ({ onLine: online }),
  });
  if (typeof win.addEventListener !== "function") win.addEventListener = () => undefined;
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
});

after(() => {
  mock.timers.reset();
});

async function status() {
  return import("../src/netStatus.ts");
}

beforeEach(async () => {
  online = true;
  const { netStatus } = await status();
  netStatus.reachable();
});

test("background and long-poll requests are ignored by the slow-notice tracker", async () => {
  const { tracksSlowRequest } = await status();
  assert.equal(tracksSlowRequest({ background: true }), false);
  assert.equal(tracksSlowRequest({ longPoll: true }), false);
  assert.equal(tracksSlowRequest({ background: true, longPoll: true }), false);
  assert.equal(tracksSlowRequest({}), true);
  assert.equal(tracksSlowRequest({ background: false }), true);
});

test("a primary request shows the slow notice after 8s and clears as soon as it settles", async () => {
  const { netStatus, SLOW_AFTER_MS } = await status();
  const settle = netStatus.track();
  assert.equal(netStatus.get().slow, 0);
  mock.timers.tick(SLOW_AFTER_MS - 1);
  assert.equal(netStatus.get().slow, 0);
  mock.timers.tick(1);
  assert.equal(netStatus.get().slow, 1);
  settle();
  assert.equal(netStatus.get().slow, 0);
});

test("settling before 8s never raises the slow notice", async () => {
  const { netStatus, SLOW_AFTER_MS } = await status();
  const settle = netStatus.track();
  mock.timers.tick(SLOW_AFTER_MS - 50);
  settle();
  mock.timers.tick(100);
  assert.equal(netStatus.get().slow, 0);
});

test("online slow API responses use Still loading copy, not Slow connection", async () => {
  const { netStatus, SLOW_AFTER_MS, SLOW_NOTICE_COPY } = await status();
  netStatus.reachable();
  const settle = netStatus.track();
  mock.timers.tick(SLOW_AFTER_MS);
  assert.equal(netStatus.get().slow > 0, true);
  assert.equal(netStatus.get().slowTone, "loading");
  assert.equal(SLOW_NOTICE_COPY[netStatus.get().slowTone][0], "Still loading…");
  assert.match(SLOW_NOTICE_COPY.loading[1], /Taking longer than usual/);
  settle();
});

test("two timeouts raise Slow connection even after those requests settle", async () => {
  const { netStatus, SLOW_NOTICE_COPY } = await status();
  netStatus.noteTimeout();
  assert.equal(netStatus.get().slow, 0);
  netStatus.noteTimeout();
  assert.equal(netStatus.get().slow > 0, true);
  assert.equal(netStatus.get().slowTone, "connection");
  assert.equal(SLOW_NOTICE_COPY[netStatus.get().slowTone][0], "Slow connection");
});

test("a successful answer clears a timeout-burst slow notice", async () => {
  const { netStatus } = await status();
  netStatus.noteTimeout();
  netStatus.noteTimeout();
  assert.equal(netStatus.get().slow > 0, true);
  netStatus.reachable();
  assert.equal(netStatus.get().slow, 0);
});

test("settle is idempotent so the slow notice cannot stick from a double finish", async () => {
  const { netStatus, SLOW_AFTER_MS } = await status();
  const settle = netStatus.track();
  mock.timers.tick(SLOW_AFTER_MS);
  assert.equal(netStatus.get().slow, 1);
  settle();
  settle();
  assert.equal(netStatus.get().slow, 0);
});
