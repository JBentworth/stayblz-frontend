/** Mobile bottom bar: four chosen destinations, plus Menu in the fifth slot. */

export type TabId =
  | "dashboard"
  | "entries"
  | "claim"
  | "horses"
  | "barnHorses"
  | "nominations"
  | "feeds"
  | "market"
  | "auctions"
  | "chat"
  | "paddock"
  | "billing"
  | "tv"
  | "tasks"
  | "publish"
  | "admin";

export type TabDestination = {
  id: TabId;
  to: string;
  /** Short label on the bar. */
  label: string;
  /** Full name in the customizer and for screen readers. */
  name: string;
  admin?: boolean;
  team?: boolean;
  nominations?: boolean;
  barn?: boolean;
};

export const TAB_DESTINATIONS: TabDestination[] = [
  { id: "dashboard", to: "/dashboard", label: "Overview", name: "Dashboard" },
  { id: "entries", to: "/stayblz-data", label: "Entries", name: "Entries & Results" },
  { id: "claim", to: "/claim-game", label: "Claim", name: "Claim Game" },
  { id: "horses", to: "/account/horses", label: "Horses", name: "My horses" },
  { id: "barnHorses", to: "/inventory", label: "Barn", name: "Barn horses", barn: true },
  { id: "nominations", to: "/nominations", label: "Stakes", name: "Nominations", nominations: true },
  { id: "feeds", to: "/community", label: "Community", name: "Community" },
  { id: "market", to: "/marketplace", label: "Market", name: "Marketplace" },
  { id: "auctions", to: "/auctions", label: "Sales", name: "Auctions & Catalogs" },
  { id: "chat", to: "/messages", label: "Chat", name: "Messages" },
  { id: "paddock", to: "/paddock", label: "Paddock", name: "Stayblz Paddock" },
  { id: "billing", to: "/billing", label: "Billing", name: "Billing" },
  { id: "tv", to: "/tv", label: "TV", name: "Stayblz TV" },
  { id: "tasks", to: "/tasks", label: "Tasks", name: "Team tasks", team: true },
  { id: "publish", to: "/admin/racing", label: "Publish", name: "Publish racing", admin: true },
  { id: "admin", to: "/administration", label: "Admin", name: "Administration", admin: true },
];

export const DEFAULT_TAB_IDS: TabId[] = ["dashboard", "feeds", "market", "chat"];

export const TAB_COUNT = 4;

export const TAB_EVENT = "stayblz-bottom-tabs";

export function tabStorageKey(userId?: string | null) {
  return `stayblz.bottom_tabs.${userId || "guest"}`;
}

function announceTabs() {
  window.dispatchEvent(new Event(TAB_EVENT));
}

export function allowedTabs(opts: { admin: boolean; team: boolean; nominations: boolean; barn?: boolean }) {
  return TAB_DESTINATIONS.filter((tab) => {
    if (tab.admin && !opts.admin) return false;
    if (tab.team && !opts.team && !opts.admin) return false;
    if (tab.nominations && !opts.nominations) return false;
    if (tab.barn && !opts.barn) return false;
    return true;
  });
}

export function readTabIds(userId: string | null | undefined, allowed: TabDestination[]): TabId[] {
  const allowedIds = new Set(allowed.map((tab) => tab.id));
  const fallback = DEFAULT_TAB_IDS.filter((id) => allowedIds.has(id));
  try {
    const raw = localStorage.getItem(tabStorageKey(userId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const ids = parsed.filter((id): id is TabId => typeof id === "string" && allowedIds.has(id as TabId));
    const unique = [...new Set(ids)];
    return unique.length === TAB_COUNT ? unique : fallback;
  } catch {
    return fallback;
  }
}

export function writeTabIds(userId: string | null | undefined, ids: TabId[]) {
  try {
    localStorage.setItem(tabStorageKey(userId), JSON.stringify(ids));
  } catch {
    /* The bar still updates for this visit. */
  }
  announceTabs();
}

export function clearTabIds(userId: string | null | undefined) {
  try {
    localStorage.removeItem(tabStorageKey(userId));
  } catch {
    /* Defaults apply for this visit. */
  }
  announceTabs();
}
