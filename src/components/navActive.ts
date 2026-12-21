/**
 * Which menu item a page belongs to. The side menu, the phone menu and the bottom bar all ask this,
 * so a page inside a section (one race, one hip, one invoice) lights the same item everywhere.
 * An entry ending in "/" matches everything under it; any other entry matches that page and the pages under it.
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

export function isNavActive(to: string, path: string) {
  if ((EXCEPT[to] ?? []).some((base) => under(path, base))) return false;
  return (SECTIONS[to] ?? [to]).some((base) => under(path, base));
}
