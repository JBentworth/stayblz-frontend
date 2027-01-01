/**
 * Which menu item a page belongs to. The side menu, the phone menu and the bottom bar all ask this,
 * so a page inside a section (one race, one hip, one invoice) lights the same item everywhere.
 * An entry ending in "/" matches everything under it; any other entry matches that page and the pages under it.
 */
const SECTIONS: Record<string, string[]> = {
  "/stayblz-data/entries": ["/stayblz-data/entries", "/stayblz-data", "/entries", "/racing/days", "/racing/races"],
  "/stayblz-data/results": ["/stayblz-data/results", "/results"],
  "/nominations": ["/nominations"],
  "/account/horses": ["/account/horses", "/community/horses/"],
  "/inventory": ["/inventory"],
  "/my-racing": ["/my-racing", "/following"],
  "/watch-groups": ["/watch-groups"],
  "/auctions": ["/auctions", "/auction/hips", "/auction/catalog", "/sale-catalogs"],
  "/community": ["/community", "/p/"],
  "/billing": ["/billing"],
  "/administration": ["/administration", "/admin/billing", "/admin/auction", "/admin/nominations"],
};

/** Pages that sit under an item's address but belong to another item. */
const EXCEPT: Record<string, string[]> = {
  "/stayblz-data": ["/stayblz-data/results"],
  "/stayblz-data/entries": ["/stayblz-data/results"],
  "/account": ["/account/horses"],
  "/community": ["/community/horses/"],
  "/workspace": ["/workspace/virtual", "/workspace/billing", "/workspace/reproduction", "/workspace/barn-watch"],
};

const under = (path: string, base: string) =>
  base.endsWith("/") ? path.startsWith(base) : path === base || path.startsWith(`${base}/`);

const destOf = (to: string) => {
  const cut = to.indexOf("?");
  return cut === -1 ? { path: to, query: "" } : { path: to.slice(0, cut), query: to.slice(cut + 1) };
};

const queryOf = (search: string) => new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

/** Members directory lives on the community hub with `?tab=members`. */
const membersView = (path: string, search: string) => path === "/community" && queryOf(search).get("tab") === "members";

export function isNavActive(to: string, path: string, search = "") {
  const dest = destOf(to);
  if (dest.query) {
    if (path !== dest.path) return false;
    const wanted = new URLSearchParams(dest.query);
    const current = queryOf(search);
    for (const [key, value] of wanted) {
      if (current.get(key) !== value) return false;
    }
    return true;
  }
  if ((EXCEPT[dest.path] ?? []).some((base) => under(path, base))) return false;
  // Feeds stays on the feed view; the Members item owns `?tab=members`.
  if (dest.path === "/community" && membersView(path, search)) return false;
  return (SECTIONS[dest.path] ?? [dest.path]).some((base) => under(path, base));
}
