import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  apiGetCacheKey,
  clearApiGetCache,
  getCacheTtlMs,
  isTransientGetValue,
  readApiGetCache,
  releaseApiGet,
  shareApiGet,
  shouldCacheGet,
  GET_CACHE_TTL_MS,
  STATUS_CACHE_TTL_MS,
  DASHBOARD_CACHE_TTL_MS,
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
  assert.equal(getCacheTtlMs("/api/features"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/ai/assistant/reminders"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/ai/assistant/proactive"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/tv/status"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/ai/status"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/notifications/settings"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/community/me"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/updates?limit=12"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/ai/assistant/reminders"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/workspaces"), STATUS_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/messages/unread?since=1"), GET_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/stayblz-data/formfav/overview?track="), DASHBOARD_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/dashboard/growth"), DASHBOARD_CACHE_TTL_MS);
  assert.equal(getCacheTtlMs("/api/nominations/my-schedule?window=month"), DASHBOARD_CACHE_TTL_MS);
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
    shareApiGet(key, "/api/dashboard/growth", load).promise,
    shareApiGet(key, "/api/dashboard/growth", load).promise,
  ]);
  releaseApiGet(key, false);
  releaseApiGet(key, false);
  assert.equal(loads, 1);
  assert.deepEqual(first, second);
  const third = await shareApiGet(key, "/api/dashboard/growth", load).promise;
  releaseApiGet(key, false);
  assert.equal(loads, 1);
  assert.deepEqual(third, first);
});

test("refreshing horse history and profile answers are not reused by the next poll", () => {
  assert.equal(isTransientGetValue({ historyRefreshing: true }), true);
  assert.equal(isTransientGetValue({ profileRefreshing: true }), true);
  assert.equal(isTransientGetValue({ profile_refreshing: true }), true);
  assert.equal(isTransientGetValue({ profile: { refreshing: true } }), true);
  assert.equal(isTransientGetValue({ horse: { profileRefreshing: true } }), true);
  assert.equal(isTransientGetValue({ horse: { profile: { refreshing: true } } }), true);
  assert.equal(isTransientGetValue({ historyRefreshing: false, profileRefreshing: false, races: [] }), false);
});

test("a building catalog poll is not reused, and the last aborted waiter cancels the shared GET", async () => {
  assert.equal(isTransientGetValue({ status: "building" }), true);
  const key = apiGetCacheKey("/api/catalog-hips/hip-stable-1/page");
  writeApiGetCache(key, "/api/catalog-hips/hip-stable-1/page", { status: "building" });
  assert.equal(readApiGetCache(key), undefined);

  let aborted = false;
  const load = (signal: AbortSignal) =>
    new Promise<{ ok: true }>((resolve, reject) => {
      signal.addEventListener("abort", () => {
        aborted = true;
        reject(new DOMException("Aborted", "AbortError"));
      });
      setTimeout(() => resolve({ ok: true }), 50);
    });
  const shared = shareApiGet(key, "/api/catalog-hips/hip-stable-1/page", load);
  releaseApiGet(key, true);
  await assert.rejects(shared.promise, (error: unknown) => error instanceof DOMException && error.name === "AbortError");
  assert.equal(aborted, true);

  aborted = false;
  const retry = shareApiGet(key, "/api/catalog-hips/hip-stable-1/page", load);
  assert.deepEqual(await retry.promise, { ok: true });
  releaseApiGet(key, false);
  assert.equal(aborted, false);
});

test("clearing the GET cache drops shared user data", async () => {
  const key = apiGetCacheKey("/api/marketplace/listings/1");
  writeApiGetCache(key, "/api/marketplace/listings/1", { id: "1" });
  assert.deepEqual(readApiGetCache(key), { id: "1" });
  clearApiGetCache();
  assert.equal(readApiGetCache(key), undefined);
});

test("clearing the cache does not abort a GET the page is still waiting on", async () => {
  const key = apiGetCacheKey("/api/nominations/my-schedule?window=month");
  let aborted = false;
  const load = (signal: AbortSignal) =>
    new Promise<{ items: [] }>((resolve, reject) => {
      signal.addEventListener("abort", () => {
        aborted = true;
        reject(new DOMException("Aborted", "AbortError"));
      });
      setTimeout(() => resolve({ items: [] }), 30);
    });
  const shared = shareApiGet(key, "/api/nominations/my-schedule?window=month", load);
  clearApiGetCache();
  assert.deepEqual(await shared.promise, { items: [] });
  releaseApiGet(key, false);
  assert.equal(aborted, false);
  assert.equal(readApiGetCache(key), undefined);
});
