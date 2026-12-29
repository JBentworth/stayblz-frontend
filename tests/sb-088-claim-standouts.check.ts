import assert from "node:assert/strict";
import test from "node:test";
import {
  CLAIM_STANDOUTS_KEY,
  CLAIM_STANDOUTS_TIMEOUT_MS,
  claimStandoutsLoadKey,
  showClaimStandoutsLoading,
} from "../src/components/overview/claimStandoutsLoad.ts";

test("SB-088: dashboard Claim Standouts waits past 8s for cold picks while staying bounded", () => {
  assert.equal(CLAIM_STANDOUTS_TIMEOUT_MS, 20_000);
  assert.ok(CLAIM_STANDOUTS_TIMEOUT_MS > 8_000);
});

test("SB-088: dashboard Claim Standouts defers fetching while startup session restore is in flight", () => {
  assert.equal(claimStandoutsLoadKey(true), "");
  assert.equal(claimStandoutsLoadKey(false), CLAIM_STANDOUTS_KEY);
});

test("SB-088: loading state stays visible through restore and the pre-effect frame without flashing empty", () => {
  // Restoring session before fetch starts
  assert.equal(showClaimStandoutsLoading(true, false, false, false), true);
  // Transition frame after restoring turns false and before useTimedLoad effect sets loading=true
  assert.equal(showClaimStandoutsLoading(false, false, false, false), true);
  // Active fetch
  assert.equal(showClaimStandoutsLoading(false, true, false, false), true);
  // Real load error must render the fallback + Retry
  assert.equal(showClaimStandoutsLoading(false, false, false, true), false);
  // Loaded data renders standouts even if a background check is active
  assert.equal(showClaimStandoutsLoading(false, false, true, false), false);
  assert.equal(showClaimStandoutsLoading(true, false, true, false), false);
});
