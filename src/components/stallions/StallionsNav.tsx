import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../auth";
import { canUse } from "../account/roles";
import { COMPARE_MAX, readCompare, writeCompare } from "./api";
import { breedInView, directoryActive, directoryPath, isKnownBreed, rememberedDirectory } from "./breeds";

/** The compare tray (up to three stallions) for one breed. An empty scope is the old unscoped tray. */
export function useCompare(scope = "") {
  const [ids, setIds] = useState<string[]>(() => readCompare(scope));
  useEffect(() => {
    const sync = () => setIds(readCompare(scope));
    sync();
    window.addEventListener("stallions-compare", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("stallions-compare", sync);
      window.removeEventListener("storage", sync);
    };
  }, [scope]);
  const toggle = (id: string) => {
    const now = readCompare(scope);
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-COMPARE_MAX);
    writeCompare(next, scope);
    setIds(next);
  };
  const clear = () => {
    writeCompare([], scope);
    setIds([]);
  };
  return { ids, toggle, clear, full: ids.length >= COMPARE_MAX };
}

const SECTIONS = [
  { id: "directory", label: "Directory", signedIn: false },
  { id: "mating", label: "Mating check", signedIn: false },
  { id: "compare", label: "Compare", signedIn: false },
  { id: "manage", label: "My stallions", signedIn: true },
  { id: "requests", label: "Requests", signedIn: true },
  { id: "claims", label: "My claims", signedIn: true },
  { id: "mares", label: "My mares", signedIn: true },
] as const;

/**
 * Header for every Stayblz Stallions page: title, a short line, page actions and one compact section switch
 * (the feature's tools live here, not in the sidebar).
 */
export default function StallionsNav({
  title,
  kicker = "Stayblz Stallions",
  lead,
  actions,
  signedIn,
  breed: breedProp,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  signedIn: boolean;
  /** The breed this page belongs to, so Directory, mating and compare stay inside it. */
  breed?: string;
}) {
  const tabs = useRef<HTMLElement>(null);
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const admin = canUse(user, "admin");
  const breed = isKnownBreed(breedProp ?? "") ? breedProp! : breedInView(pathname, search);
  const { ids } = useCompare(breed);
  const onDirectory = directoryActive(pathname) && !!breed && pathname === directoryPath(breed);
  const directoryTo = pathname === "/stallions" ? `/stallions${search}` : onDirectory ? `${pathname}${search}` : breed ? directoryPath(breed) : rememberedDirectory()?.to ?? "/stallions";
  const matingTo = (() => {
    const params = new URLSearchParams(pathname.startsWith("/stallions/mating") ? search : "");
    if (breed) params.set("breed", breed);
    const query = params.toString();
    return `/stallions/mating${query ? `?${query}` : ""}`;
  })();
  const compareTo = (() => {
    const params = new URLSearchParams(pathname.startsWith("/stallions/compare") ? search : "");
    if (breed) params.set("breed", breed);
    else params.delete("breed");
    const query = params.toString();
    return `/stallions/compare${query ? `?${query}` : ""}`;
  })();
  const href = (id: (typeof SECTIONS)[number]["id"]) =>
    id === "directory" ? directoryTo : id === "mating" ? matingTo : id === "compare" ? compareTo : id === "manage" ? "/stallions/manage" : id === "requests" ? "/stallions/requests" : id === "claims" ? "/stallions/claims" : "/stallions/mares";
  const active = (id: (typeof SECTIONS)[number]["id"]) =>
    id === "directory" ? directoryActive(pathname) : id === "claims" ? pathname.startsWith("/stallions/claims") : pathname.startsWith(`/stallions/${id}`);
  // On phones the switch scrolls sideways: keep the current section in view.
  useEffect(() => {
    const on = tabs.current?.querySelector<HTMLElement>(".st-tab.is-on");
    const box = tabs.current;
    if (on && box && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [pathname]);
  return (
    <header className="st-head">
      <div className="st-head-row">
        <div className="st-head-text">
          <span className="st-kicker">{kicker}</span>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
        {actions && <div className="st-head-actions">{actions}</div>}
      </div>
      <nav ref={tabs} className="st-tabs" aria-label="Stayblz Stallions">
        {SECTIONS.filter((t) => signedIn || !t.signedIn).map((t) => (
          <NavLink key={t.id} to={href(t.id)} className={() => `st-tab${active(t.id) ? " is-on" : ""}`}>
            {t.label}
            {t.id === "compare" && ids.length > 0 && <span className="st-tab-count">{ids.length}</span>}
          </NavLink>
        ))}
        {admin && (
          <NavLink to="/stallions/admin/unclaimed" className={() => `st-tab${pathname.startsWith("/stallions/admin") ? " is-on" : ""}`}>
            Admin
          </NavLink>
        )}
        {!signedIn && (
          <Link to="/signup" className="st-tab st-tab-cta">
            List your stallion
          </Link>
        )}
      </nav>
    </header>
  );
}

/** The plain-words notice under every directory and stallion page (boss: "a disclaimer for the market place"). */
export function StallionsDisclaimer() {
  return (
    <p className="st-disclaimer">
      Stayblz connects stallion owners and breeders and isn't part of any booking. Owners write their own pages: Stayblz
      doesn't check fees, race records, fertility, genetic results or registration. Confirm them with the owner, the
      breed registry and your vet before you book. Figures marked "Stayblz racing data" come from race results we
      publish and only cover the tracks we carry. <Link to="/legal">Terms of Service</Link>
    </p>
  );
}
