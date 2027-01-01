import { useLocation, useNavigate } from "react-router-dom";
import { rememberedDirectory } from "../stallions/breeds";

/** Where "Back" goes when there is no earlier page in this tab (opened from a link, a new tab, the home screen app). */
export function parentOf(pathname: string, signedIn = true): { to: string; label: string } {
  const home = signedIn ? { to: "/dashboard", label: "Overview" } : { to: "/", label: "Home" };
  if (/^\/updates\/manage\/.+/.test(pathname)) return { to: "/updates/manage", label: "Manage posts" };
  if (pathname.startsWith("/updates/")) return { to: "/updates", label: "Updates" };
  if (pathname.startsWith("/admin/racing/")) return { to: "/admin/racing", label: "Publish racing" };
  if (pathname.startsWith("/admin/billing")) return { to: "/administration", label: "Administration" };
  if (pathname.startsWith("/billing/invoices/")) return { to: "/billing/history", label: "Invoices & receipts" };
  if (pathname.startsWith("/billing/")) return { to: "/billing", label: "Billing" };
  if (/^\/workspace\/billing\/invoices\/.+/.test(pathname)) return { to: "/workspace/billing/invoices", label: "Invoices" };
  if (/^\/workspace\/billing\/clients\/.+/.test(pathname)) return { to: "/workspace/billing/clients", label: "Clients" };
  if (pathname.startsWith("/workspace/billing/")) return { to: "/workspace/billing", label: "Barn office" };
  if (pathname === "/workspace/billing") return { to: "/workspace", label: "Workspace overview" };
  if (/^\/workspace\/reproduction\/mares\/.+/.test(pathname)) return { to: "/workspace/reproduction?tab=mares", label: "Mares" };
  if (pathname.startsWith("/workspace/reproduction")) return { to: "/workspace", label: "Workspace overview" };
  if (/^\/workspace\/barn-watch\/.+/.test(pathname)) return { to: "/workspace/barn-watch", label: "Barn Watch" };
  if (pathname.startsWith("/workspace/barn-watch")) return { to: "/workspace", label: "Workspace overview" };
  if (pathname.startsWith("/racing/")) return { to: "/stayblz-data", label: "Entries & Results" };
  if (/^\/stallions\/manage\/.+/.test(pathname)) return signedIn ? { to: "/stallions/manage", label: "My stallions" } : { to: "/stallions", label: "Stallions" };
  if (/^\/stallions\/[0-9a-f-]{36}$/.test(pathname)) return rememberedDirectory() ?? { to: "/stallions", label: "Stallions" };
  if (pathname.startsWith("/stallions/")) return { to: "/stallions", label: "Stallions" };
  if (pathname.startsWith("/messages/")) return { to: "/messages", label: "Stayblz Chat" };
  if (pathname.startsWith("/team-messages/")) return { to: "/team-messages", label: "Team chat" };
  if (pathname.startsWith("/paddock/")) return signedIn ? { to: "/paddock", label: "Stayblz Paddock" } : home;
  if (/^\/p\/[A-Za-z0-9_-]{1,80}$/.test(pathname)) return signedIn ? { to: "/community", label: "Feeds" } : home;
  if (/^\/account\/horses\/.+\/care\/?$/.test(pathname)) return { to: "/account/horses", label: "My horses" };
  if (/^\/inventory\/.+/.test(pathname)) {
    let filter = "";
    try {
      filter = sessionStorage.getItem("stayblz.inventory.filter") ?? "";
    } catch {
      filter = "";
    }
    const query = filter && filter !== "all" ? `?filter=${encodeURIComponent(filter)}` : "";
    return { to: `/inventory${query}`, label: "Inventory" };
  }
  if (pathname.startsWith("/account/")) return { to: "/account", label: "My account" };
  if (pathname.startsWith("/auction/catalog")) return { to: "/auction/catalog/built", label: "Back" };
  if (pathname.startsWith("/auctions/") || pathname.startsWith("/auction/hips/")) return { to: "/auctions", label: "Auctions & Catalogs" };
  if (pathname.startsWith("/nominations/")) return { to: "/nominations", label: "Nominations" };
  if (pathname.startsWith("/admin/nominations/")) return { to: "/admin/nominations", label: "Nominations admin" };
  if (pathname === "/admin/nominations" || pathname === "/admin/auction") return { to: "/administration", label: "Administration" };
  if (pathname.startsWith("/tv/")) return { to: "/tv", label: "Stayblz TV" };
  if (pathname.startsWith("/community/")) return { to: "/community", label: "Feeds" };
  if (pathname.startsWith("/pps/")) return { to: "/pps", label: "Past performances" };
  if (/^\/marketplace\/[^/]+$/.test(pathname)) return signedIn ? { to: "/marketplace", label: "Marketplace" } : { to: "/", label: "Marketplace" };
  return home;
}

export const BackIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

/**
 * A Back button for every page, so nobody gets stuck (phones and the installed app have no
 * browser back button). Goes to the previous page in this tab when there is one, otherwise to
 * the page above this one.
 */
export default function BackButton({
  className = "",
  signedIn = true,
  iconOnly = false,
  fallback,
}: {
  className?: string;
  signedIn?: boolean;
  iconOnly?: boolean;
  fallback?: { to: string; label: string };
}) {
  const navigate = useNavigate();
  const location = useLocation();
  // The router numbers its history entries (idx). 0 = the first Stayblz page in this tab, so
  // history.back() would leave the site. Redirects replace the entry and keep idx at 0.
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  const hasHistory = typeof idx === "number" ? idx > 0 : location.key !== "default";
  const parent = fallback ?? parentOf(location.pathname, signedIn);
  // Barn office pages keep one Back label so the chip never repeats the page title.
  const searchParams = location.pathname.startsWith("/stayblz-data") ? new URLSearchParams(location.search) : null;
  const inEntriesDrilldown = Boolean(searchParams?.has("meeting"));
  const inResultsDrilldown = Boolean(location.pathname.startsWith("/stayblz-data/results") && searchParams?.has("track"));
  const drilldownLabel = inEntriesDrilldown ? "Entries" : inResultsDrilldown ? "Results" : null;
  const barnOffice = location.pathname === "/workspace/billing" || location.pathname.startsWith("/workspace/billing/");
  const plain = parent.label === "Back" || barnOffice;
  const label = drilldownLabel ? `Back to ${drilldownLabel}` : hasHistory || plain ? "Back" : `Back to ${parent.label}`;
  const text = drilldownLabel ?? (hasHistory || plain ? "Back" : parent.label);
  return (
    <button
      type="button"
      className={`sb-back${iconOnly ? " is-icon" : ""}${className ? ` ${className}` : ""}`}
      onClick={() => (hasHistory ? navigate(-1) : navigate(parent.to))}
      aria-label={label}
      title={label}
    >
      <BackIcon />
      {!iconOnly && <span>{text}</span>}
    </button>
  );
}
