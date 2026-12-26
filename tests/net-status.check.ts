import assert from "node:assert/strict";
import { before, beforeEach, test } from "node:test";

type HealthMode = "ok" | "down" | "hang";

let healthMode: HealthMode = "ok";
let healthCalls = 0;
let online = true;

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

before(async () => {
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
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.includes("/api/health")) throw new Error(`unexpected fetch ${url}`);
    healthCalls += 1;
    if (healthMode === "hang") return new Promise(() => undefined);
    if (healthMode === "down") return jsonResponse({ ok: false }, 502);
    return jsonResponse({ ok: true });
  }) as typeof fetch;
});

async function status() {
  return import("../src/netStatus.ts");
}

async function waitFor(predicate: () => boolean, ms = 1000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(predicate(), true);
}

beforeEach(async () => {
  healthMode = "ok";
  healthCalls = 0;
  online = true;
  const { netStatus } = await status();
  netStatus.reachable();
});

test("confirmDown leaves Stayblz reachable when /api/health returns ok", async () => {
  const { netStatus } = await status();
  healthMode = "ok";
  netStatus.confirmDown();
  await waitFor(() => healthCalls === 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(netStatus.get().unreachable, false);
});

test("confirmDown marks unreachable only after /api/health also fails", async () => {
  const { netStatus } = await status();
  healthMode = "down";
  netStatus.confirmDown();
  assert.equal(netStatus.get().unreachable, false);
  await waitFor(() => netStatus.get().unreachable);
  assert.equal(healthCalls, 1);
});

test("concurrent confirmDown calls share one /api/health probe", async () => {
  const { netStatus } = await status();
  healthMode = "down";
  netStatus.confirmDown();
  netStatus.confirmDown();
  netStatus.confirmDown();
  await waitFor(() => netStatus.get().unreachable);
  assert.equal(healthCalls, 1);
});

test("offline confirmDown marks unreachable without waiting on /api/health", async () => {
  const { netStatus } = await status();
  online = false;
  netStatus.confirmDown();
  assert.equal(netStatus.get().unreachable, true);
  assert.equal(healthCalls, 0);
});

test("Try now still clears unreachable when /api/health recovers", async () => {
  const { netStatus } = await status();
  healthMode = "down";
  netStatus.confirmDown();
  await waitFor(() => netStatus.get().unreachable);
  healthMode = "ok";
  assert.equal(await netStatus.checkNow(), true);
  assert.equal(netStatus.get().unreachable, false);
});
