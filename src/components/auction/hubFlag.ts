const KEY = "stayblz.auctionsHub";

/** Upcoming Auctions hub. Off until this flag is set, so the current sale list stays as it is. */
export function auctionsHubEnabled(): boolean {
  if (import.meta.env.VITE_AUCTIONS_HUB === "1") return true;
  try {
    if (localStorage.getItem(KEY) === "1") return true;
    if (new URLSearchParams(window.location.search).get("auctionsHub") === "1") {
      localStorage.setItem(KEY, "1");
      return true;
    }
  } catch {
    /* Private browsing still shows the current auction list. */
  }
  return false;
}
