/** Background GETs must not retry a 503 schema_pending answer after 700ms. */
import assert from "node:assert/strict";
import { before, beforeEach, test } from "node:test";

type Mode = "schema_pending" | "503" | "ok";

let mode: Mode = "ok";
let dataCalls = 0;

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

function jsonResponse(status: number, body: unknown) {
  const payload = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => JSON.parse(payload) as unknown,
    clone() {
      return jsonResponse(status, body);
    },
  };
}

before(() => {
  Object.defineProperty(globalThis, "localStorage", { value: new Store(), configurable: true });
  Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true });
  if (typeof globalThis.addEventListener !== "function") {
    globalThis.addEventListener = () => undefined;
    globalThis.removeEventListener = () => undefined;
  }
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/health")) return jsonResponse(200, { ok: true });
    dataCalls += 1;
    if (mode === "schema_pending") {
      return jsonResponse(503, {
        error: "Reproduction records are not on this database yet.",
        code: "schema_pending",
        migrationPending: true,
      });
    }
    if (mode === "503") return jsonResponse(503, { error: "Unavailable" });
    return jsonResponse(200, { activeMares: 1 });
  }) as typeof fetch;
});

async function apiModule() {
  return import("../src/api.ts");
}

beforeEach(async () => {
  mode = "ok";
  dataCalls = 0;
  const { clearApiGetCache } = await apiModule();
  clearApiGetCache();
});

test("a background GET does not retry 503 schema_pending", async () => {
  const { api, ApiError } = await apiModule();
  mode = "schema_pending";
  await assert.rejects(
    () => api.get("/api/workspace/reproduction/overview", { headers: { "X-Stayblz-Stable": "stable-1" } }),
    (error: unknown) => error instanceof ApiError && error.status === 503 && error.code === "schema_pending",
  );
  assert.equal(dataCalls, 1);
});

test("a background GET still retries a transient 503 once", async () => {
  const { api, ApiError } = await apiModule();
  mode = "503";
  await assert.rejects(
    () => api.get("/api/workspace/reproduction/mares", { headers: { "X-Stayblz-Stable": "stable-1" } }),
    (error: unknown) => error instanceof ApiError && error.status === 503,
  );
  assert.equal(dataCalls, 2);
});
