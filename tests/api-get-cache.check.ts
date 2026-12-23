import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  apiGetCacheKey,
  clearApiGetCache,
  getCacheTtlMs,
  readApiGetCache,
  shareApiGet,
  shouldCacheGet,
  STATUS_CACHE_TTL_MS,
  writeApiGetCache,
} from "../src/apiGetCache.ts";

beforeEach(() => {
  clearApiGetCache();
});

test("GET cache keys keep workspace headers apart and skip auth reads", () => {
  assert.equal(shouldCacheGet("/api/dashboard/growth"), true);
  assert.equal(shouldCacheGet("/api/auth/me"), false);
  assert.equal(apiGetCacheKey("/api/workspace", { "X-Stayblz-Stable": "a" }), "/api/workspace::a");
  assert.notEqual(
    apiGetCacheKey("/api/workspace", { "X-Stayblz-Stable": "a" }),
    apiGetCacheKey("/api/workspace", { "X-Stayblz-Stable": "b" }),
  );
  assert.equal(getCacheTtlMs("/api/claim-game/status"), STATUS_CACHE_TTL_MS);
});

test("in-flight GETs share one promise and a short TTL serves the next reader", async () => {
  let loads = 0;
  const load = () =>
    new Promise<{ n: number }>((resolve) => {
      loads += 1;
      setTimeout(() => resolve({ n: loads }), 20);
    });
  const key = apiGetCacheKey("/api/dashboard/growth");
  const [first, second] = await Promise.all([
    shareApiGet(key, "/api/dashboard/growth", load),
    shareApiGet(key, "/api/dashboard/growth", load),
  ]);
  assert.equal(loads, 1);
  assert.deepEqual(first, second);
  const third = await shareApiGet(key, "/api/dashboard/growth", load);
  assert.equal(loads, 1);
  assert.deepEqual(third, first);
});

test("clearing the GET cache drops shared user data", async () => {
  const key = apiGetCacheKey("/api/marketplace/listings/1");
  writeApiGetCache(key, "/api/marketplace/listings/1", { id: "1" });
  assert.deepEqual(readApiGetCache(key), { id: "1" });
  clearApiGetCache();
  assert.equal(readApiGetCache(key), undefined);
});
