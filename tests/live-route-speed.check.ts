import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("shell badge reads wait until the active route has a head start", () => {
  const idle = readFileSync("src/shellIdle.ts", "utf8");
  const layout = readFileSync("src/components/Layout.tsx", "utf8");
  const updates = readFileSync("src/components/updates/UpdatesContext.tsx", "utf8");
  const ai = readFileSync("src/ai/context.tsx", "utf8");
  const tv = readFileSync("src/tv/useLiveBroadcasts.ts", "utf8");
  const flags = readFileSync("src/features/flags.ts", "utf8");
  const app = readFileSync("src/App.tsx", "utf8");
  const prefetch = readFileSync("src/routePrefetch.ts", "utf8");
  assert.match(idle, /export function afterShellBadgeIdle/);
  assert.match(idle, /window.setTimeout\(scheduleIdle, 900\)/);
  assert.match(layout, /afterShellBadgeIdle/);
  assert.match(updates, /afterShellBadgeIdle/);
  assert.match(ai, /afterShellBadgeIdle/);
  assert.match(tv, /afterShellBadgeIdle/);
  assert.match(flags, /whenRouteReadyPromise/);
  assert.match(flags, /lastKnownFeatures\(\)/);
  assert.match(flags, /listeners\.add\(hear\)/);
  assert.doesNotMatch(app, /prefetchRouteData\("\/account\/horses"\)/);
  assert.match(prefetch, /setTimeout\(\(\) => idle\(step\), 1600\)/);
});

test("workspace billing and virtual keep one mount when the stable list refreshes", () => {
  const gate = readFileSync("src/workspace.tsx", "utf8");
  const billing = readFileSync("src/pages/StableBilling.tsx", "utf8");
  const finance = readFileSync("src/components/billing/stable/FinanceDashboard.tsx", "utf8");
  const virtual = readFileSync("src/components/virtual/VirtualStayblz.tsx", "utf8");
  assert.match(gate, /if \(loading && !active\)/);
  assert.match(gate, /current.every\(\(row, index\)/);
  assert.match(billing, /\[billing.stableId, allowed, overviewKey\]/);
  assert.match(finance, /afterShellIdle/);
  assert.match(finance, /fetchBank\(billing.stableId\)/);
  assert.match(virtual, /clientRef/);
  assert.match(virtual, /\[version, reload, cacheKey\]/);
});

test("my-racing, stables, and claim-game keep secondary reads off the first paint", () => {
  const hub = readFileSync("src/components/virtual/TrackedHub.tsx", "utf8");
  const stables = readFileSync("src/pages/Stables.tsx", "utf8");
  const board = readFileSync("src/claim-game/Board.tsx", "utf8");
  const trainers = readFileSync("src/claim-game/TrackTrainers.tsx", "utf8");
  const prefetch = readFileSync("src/routeDataPrefetch.ts", "utf8");
  assert.doesNotMatch(hub, /preloadHorseCovers/);
  assert.match(hub, /mediaReady && item.virtual\?\.live\?\.coverImageId/);
  assert.match(hub, /afterShellBadgeIdle/);
  assert.match(stables, /\/api\/workspaces\/members/);
  assert.match(stables, /X-Stayblz-Stable/);
  assert.match(prefetch, /\/api\/workspaces\/members/);
  assert.match(board, /afterShellBadgeIdle/);
  assert.match(board, /tab === "targets" \|\| tab === "entries"/);
  assert.match(trainers, /TRAINER_CONCURRENCY = 1/);
  assert.match(trainers, /afterShellBadgeIdle/);
});

test("Claim Game holds the signed-in shell until the weekly board is ready", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  const layout = readFileSync("src/components/Layout.tsx", "utf8");
  const page = readFileSync("src/claim-game/ClaimGamePage.tsx", "utf8");
  const board = readFileSync("src/claim-game/Board.tsx", "utf8");
  const workspace = readFileSync("src/workspace.tsx", "utf8");
  assert.match(app, /pathname\.startsWith\("\/claim-game"\)/);
  assert.match(app, /holdRouteReady\(\)/);
  assert.match(layout, /path\.startsWith\("\/claim-game"\)/);
  assert.match(page, /markRouteReady\(\)/);
  assert.match(board, /markRouteReady\(\)/);
  assert.match(workspace, /whenRouteReady/);
});
