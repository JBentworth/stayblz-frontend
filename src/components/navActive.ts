/**
 * Which menu item a page belongs to. The side menu, the phone menu and the bottom bar all ask this,
 * so a page inside a section (one race, one hip, one invoice) lights the same item everywhere.
 * An entry ending in "/" matches everything under it; any other entry matches that page and the pages under it.
 * A destination may include a query (`/community?tab=members`). Pass the current search when two items share a path.
 */
const SECTIONS: Record<string, string[]> = {
  "/stayblz-data": ["/stayblz-data", "/entries", "/results", "/racing/days", "/racing/races"],
  "/nominations": ["/nominations"],
  "/account/horses": ["/account/horses", "/community/horses/"],
  "/my-racing": ["/my-racing", "/following"],
  "/auctions": ["/auctions", "/auction/hips"],
  "/auction/catalog/built": ["/auction/catalog"],
  "/community": ["/community", "/p/"],
  "/billing": ["/billing"],
  "/administration": ["/administration", "/admin/billing", "/admin/auction", "/admin/nominations"],
};

/** Pages that sit under an item's address but belong to another item. */
const EXCEPT: Record<string, string[]> = {
  "/account": ["/account/horses"],
  "/community": ["/community/horses/"],
  "/workspace": ["/workspace/virtual", "/workspace/billing"],
};

const under = (path: string, base: string) =>
  base.endsWith("/") ? path.startsWith(base) : path === base || path.startsWith(`${base}/`);

const queryOf = (value: string) => new URLSearchParams(value.startsWith("?") ? value.slice(1) : value);

const splitDest = (to: string) => {
  const i = to.indexOf("?");
  if (i === -1) return { path: to, query: new URLSearchParams() };
  return { path: to.slice(0, i), query: queryOf(to.slice(i + 1)) };
};

export function isNavActive(to: string, path: string, search?: string) {
  const dest = splitDest(to);
  const here = queryOf(search ?? "");

  // Members is the Feeds directory tab, not a separate path.
  if (dest.path === "/community" && dest.query.get("tab") === "members") {
    return path === "/community" && here.get("tab") === "members";
  }

  if ((EXCEPT[dest.path] ?? []).some((base) => under(path, base))) return false;
  if (!(SECTIONS[dest.path] ?? [dest.path]).some((base) => under(path, base))) return false;

  // When the current query is known, Feeds yields to Members on `/community?tab=members`.
  if (dest.path === "/community" && path === "/community" && search !== undefined && here.get("tab") === "members") {
    return false;
  }
  return true;
}
