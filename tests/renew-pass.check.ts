/** renewPass retries one transient refresh failure and never retries a real 401. */
import assert from "node:assert/strict";
import { before, beforeEach, test } from "node:test";

type RefreshMode = "ok" | "401" | "502-then-ok" | "503-then-ok" | "504-then-ok" | "network-then-ok" | "502";

let mode: RefreshMode = "ok";
let refreshCalls = 0;

class Store {
  private rows = new Map<string, string>();
  getItem(k: string) {
    return this.rows.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.rows.set(k, String(v));
  }
  removeItem(k: string) {
    this.rows.delete(k);
  }
}

function jsonResponse(status: number) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({}),
  };
}

before(() => {
  Object.defineProperty(globalThis, "localStorage", { value: new Store(), configurable: true });
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.includes("/api/auth/refresh")) throw new Error(`unexpected fetch ${url}`);
    refreshCalls += 1;
    if (mode === "network-then-ok") {
      if (refreshCalls === 1) throw new TypeError("Failed to fetch");
      return jsonResponse(200);
    }
    if (mode === "401") return jsonResponse(401);
    if (mode === "502") return jsonResponse(502);
    if (mode === "502-then-ok") return jsonResponse(refreshCalls === 1 ? 502 : 200);
    if (mode === "503-then-ok") return jsonResponse(refreshCalls === 1 ? 503 : 200);
    if (mode === "504-then-ok") return jsonResponse(refreshCalls === 1 ? 504 : 200);
    return jsonResponse(200);
  }) as typeof fetch;
});

async function api() {
  return import("../src/api.ts");
}

beforeEach(() => {
  mode = "ok";
  refreshCalls = 0;
});

test("renewPass retries once after a 502 and then succeeds", async () => {
  const { renewPass } = await api();
  mode = "502-then-ok";
  assert.equal(await renewPass(), true);
  assert.equal(refreshCalls, 2);
  const { renewRefused } = await api();
  assert.equal(renewRefused, false);
});

test("renewPass retries once after a 503 and then succeeds", async () => {
  const { renewPass } = await api();
  mode = "503-then-ok";
  assert.equal(await renewPass(), true);
  assert.equal(refreshCalls, 2);
});

test("renewPass retries once after a 504 and then succeeds", async () => {
  const { renewPass } = await api();
  mode = "504-then-ok";
  assert.equal(await renewPass(), true);
  assert.equal(refreshCalls, 2);
});

test("renewPass retries once after a network error and then succeeds", async () => {
  const { renewPass } = await api();
  mode = "network-then-ok";
  assert.equal(await renewPass(), true);
  assert.equal(refreshCalls, 2);
});

test("renewPass does not retry a real 401", async () => {
  const { renewPass } = await api();
  mode = "401";
  assert.equal(await renewPass(), false);
  assert.equal(refreshCalls, 1);
  const { renewRefused } = await api();
  assert.equal(renewRefused, true);
});

test("renewPass retries a lasting 502 only once", async () => {
  const { renewPass } = await api();
  mode = "502";
  assert.equal(await renewPass(), false);
  assert.equal(refreshCalls, 2);
  const { renewRefused } = await api();
  assert.equal(renewRefused, false);
});
