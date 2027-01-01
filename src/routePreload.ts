/**
 * Warm a route's own file as soon as a person aims at its link, so the click
 * does not wait on the download. Paths match the signed-in sidebar and footer.
 */
const loaders: Record<string, () => Promise<unknown>> = {
  "/dashboard": () => import("./pages/Dashboard"),
  "/stayblz-data": () => import("./pages/StayblzData"),
  "/claim-game": () => import("./claim-game/ClaimGamePage"),
  "/challenge": () => import("./challenge/LeaderboardPage"),
  "/ai": () => import("./ai/AiPage"),
  "/account/horses": () => import("./pages/MyHorses"),
  "/marketplace": () => import("./pages/Marketplace"),
  "/stallions": () => import("./pages/Stallions"),
  "/auction/catalog": () => import("./components/auction/StayblzCatalogView"),
  "/sale-catalogs": () => import("./components/auction/StayblzCatalogView"),
  "/auctions": () => import("./pages/Auctions"),
  "/tv": () => import("./pages/StayblzTV"),
  "/community": () => import("./pages/Feeds"),
  "/messages": () => import("./pages/Messages"),
  "/paddock": () => import("./pages/Paddock"),
  "/account": () => import("./pages/Profile"),
  "/billing": () => import("./pages/Billing"),
  "/updates": () => import("./pages/Updates"),
  "/faq": () => import("./pages/FAQ"),
  "/support": () => import("./pages/Compliance"),
  "/delete-account": () => import("./pages/Compliance"),
  "/settings/notifications": () => import("./pages/account/AccountNotifications"),
  "/account/notifications": () => import("./pages/account/AccountNotifications"),
  "/tasks": () => import("./pages/TeamTasks"),
  "/admin/racing": () => import("./pages/admin/RacingAdmin"),
  "/administration": () => import("./pages/Administration"),
  "/workspace": () => import("./pages/StableWorkspace"),
  "/inventory": () => import("./pages/Inventory"),
  "/tracker": () => import("./pages/HorseTracker"),
  "/workspace/virtual": () => import("./pages/StableVirtualStayblz"),
  "/team-messages": () => import("./pages/Messages"),
  "/stables": () => import("./pages/Stables"),
  "/workspace/billing": () => import("./pages/StableBilling"),
  "/workspace/barn-watch": () => import("./pages/BarnWatch"),
  "/nominations": () => import("./nominations/MySchedule"),
  "/my-racing": () => import("./pages/MyRacing"),
  "/watch-groups": () => import("./watch-groups/WatchGroupsPage"),
  "/status": () => import("./pages/ServiceStatus"),
};

const started = new Set<string>();

function keyFor(path: string): string | null {
  const clean = path.split("?")[0]?.split("#")[0] ?? "";
  if (loaders[clean]) return clean;
  const hit = Object.keys(loaders)
    .filter((prefix) => prefix !== "/" && (clean === prefix || clean.startsWith(`${prefix}/`)))
    .sort((a, b) => b.length - a.length)[0];
  return hit ?? null;
}

/** Start downloading the page for this address. Safe to call repeatedly. */
export function preloadForPath(path: string): void {
  const key = keyFor(path);
  if (!key || started.has(key)) return;
  started.add(key);
  void loaders[key]().catch(() => {
    started.delete(key);
  });
}
