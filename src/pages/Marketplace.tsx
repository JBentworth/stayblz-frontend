import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import HorsePortrait from "../components/HorsePortrait";
import { canUse } from "../components/account/roles";
import ListingForm from "../components/marketplace/ListingForm";
import MarketDisclaimer from "../components/marketplace/MarketDisclaimer";
import ListingSelect from "../components/marketplace/ListingSelect";
import { getListing, pictureUrl } from "../components/marketplace/media";
import { cardThumbUrl, listingMatchesKeyword, listingMatchesLocation } from "../components/marketplace/listingQuery";
import { prefetchRouteData } from "../routeDataPrefetch";
import PublicHeader from "../components/PublicHeader";

const ListingDetails = lazy(() => import("../components/marketplace/ListingDetails"));
const MessageSellerDialog = lazy(() => import("../components/marketplace/MessageSellerDialog"));
const FollowedHorsesTab = lazy(() => import("../components/marketplace/FollowedHorsesTab"));
const FacebookSharePack = lazy(() => import("../components/marketplace/FacebookSharePack"));
import { parsePedigreeFromText, type MarketplaceShareListing } from "../share/marketplaceShare";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import {
  AGE_FILTER,
  BREEDS,
  COAT,
  COLORS,
  DISCIPLINES,
  GENDERS,
  HEIGHT_FILTER,
  PRICE_STEPS,
  SORTS,
  TYPES,
  formatAge,
  formatHands,
  formatPrice,
  labelOf,
  type Listing,
  type Option,
} from "../components/marketplace/options";
import { useConfirm } from "../components/ui/Confirm";
import "../components/overview/overview.css";
import "../components/marketplace/marketplace.css";
import "../components/marketplace/marketplace-glass.css";
import "../components/marketplace/marketplace-media.css";
import "../components/layout-glass.css";
import "../components/virtual/virtual.css";
import { fmtDate } from "../appTime";

/** Every filter lives in the address, so Back, refresh and shared links keep it. */
const CHOICE_FILTERS: { key: string; label: string; options: Option[] }[] = [
  { key: "breed", label: "Breed", options: BREEDS },
  { key: "discipline", label: "Discipline", options: DISCIPLINES },
  { key: "type", label: "Type", options: TYPES },
  { key: "gender", label: "Gender", options: GENDERS },
  { key: "color", label: "Color", options: COLORS },
];
const RANGE_FILTERS: {
  label: string;
  min: string;
  max: string;
  options: Option[];
}[] = [
  { label: "Price", min: "priceMin", max: "priceMax", options: PRICE_STEPS },
  { label: "Age (years)", min: "ageMin", max: "ageMax", options: AGE_FILTER },
  {
    label: "Height",
    min: "heightMin",
    max: "heightMax",
    options: HEIGHT_FILTER,
  },
];
const FILTER_KEYS = [...CHOICE_FILTERS.map((f) => f.key), ...RANGE_FILTERS.flatMap((f) => [f.min, f.max]), "location", "q"];

/** Only values the server accepts reach the request; anything odd in the address is ignored. */
function readFilters(params: URLSearchParams) {
  const out = new URLSearchParams();
  for (const f of CHOICE_FILTERS) {
    const v = params.get(f.key);
    if (v && f.options.some((o) => o.value === v)) out.set(f.key, v);
  }
  for (const f of RANGE_FILTERS)
    for (const key of [f.min, f.max]) {
      const v = params.get(key);
      if (v && f.options.some((o) => o.value === v)) out.set(key, v);
    }
  const location = (params.get("location") ?? "").trim().slice(0, 80);
  if (location) out.set("location", location);
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  if (q) out.set("q", q);
  const sort = params.get("sort");
  if (sort && SORTS.some((s) => s.value === sort) && sort !== "newest") out.set("sort", sort);
  if (params.get("mine") === "1") out.set("mine", "1");
  return out;
}

function publicPhotoPath(url: unknown): string | null {
  if (typeof url !== "string" || !url.trim()) return null;
  try {
    const parsed = new URL(url, "https://stayblz-app.com");
    return parsed.pathname.startsWith("/api/") ? parsed.pathname : url;
  } catch {
    return url.startsWith("/") ? url : null;
  }
}

function listingFromPublic(value: unknown): Listing | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string") return null;
  const photoUrl = publicPhotoPath(row.photoUrl);
  return {
    id: row.id,
    name: row.name,
    price: typeof row.price === "number" ? row.price : 0,
    breed: typeof row.breed === "string" ? row.breed : "",
    discipline: typeof row.discipline === "string" ? row.discipline : "",
    type: typeof row.type === "string" ? row.type : "",
    gender: typeof row.gender === "string" ? row.gender : "",
    color: typeof row.color === "string" ? row.color : "",
    age: typeof row.age === "number" ? row.age : 0,
    heightIn: typeof row.heightIn === "number" ? row.heightIn : 0,
    location: typeof row.location === "string" ? row.location : "",
    sellerName: typeof row.sellerName === "string" ? row.sellerName : "",
    mine: false,
    featured: row.featured === true,
    createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : "",
    cover: null,
    photoCount: photoUrl ? 1 : 0,
    videoCount: 0,
    documentCount: 0,
    photoUrl,
    sire: typeof row.sire === "string" ? row.sire : undefined,
    dam: typeof row.dam === "string" ? row.dam : undefined,
    damSire: typeof row.damSire === "string" ? row.damSire : typeof row.broodmareSire === "string" ? row.broodmareSire : undefined,
  };
}

function useListings(query: string | null, version: number, auth: { loading: boolean; signedIn: boolean }) {
  const [state, setState] = useState<{
    loading: boolean;
    error: string;
    listings: Listing[];
    more: boolean;
  }>({ loading: true, error: "", listings: [], more: false });
  useEffect(() => {
    prefetchRouteData(`/marketplace${query ? `?${query}` : ""}`);
    // Followed horses uses a different list; skip the for-sale request until that tab is open.
    if (query === null) {
      setState({ loading: false, error: "", listings: [], more: false });
      return;
    }
    // A newer filter choice aborts the older request, so late answers never show.
    const c = new AbortController();
    setState({ loading: true, error: "", listings: [], more: false });
    const suffix = query ? `?${query}` : "";
    // While the session check is still open, paint the public list. After it settles, call one endpoint.
    const signedIn = !auth.loading && auth.signedIn;
    const path = signedIn ? `/api/marketplace/listings${suffix}` : `/api/public/marketplace${suffix}`;
    api
      .get<{ listings: unknown[]; more: boolean }>(path, { signal: c.signal })
      .then((d) => {
        if (c.signal.aborted) return;
        const rows = Array.isArray(d?.listings) ? d.listings : [];
        const listings = signedIn
          ? (rows as Listing[])
          : rows.map(listingFromPublic).filter((row): row is Listing => !!row);
        if (signedIn && !Array.isArray(d?.listings)) throw new Error("The marketplace could not be loaded.");
        setState({ loading: false, error: "", listings, more: !!d?.more });
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if (signedIn && e instanceof ApiError && e.status === 401) {
          void api
            .get<{ listings: unknown[]; more: boolean }>(`/api/public/marketplace${suffix}`, { signal: c.signal })
            .then((d) => {
              if (c.signal.aborted) return;
              const listings = (Array.isArray(d?.listings) ? d.listings : []).map(listingFromPublic).filter((row): row is Listing => !!row);
              setState({ loading: false, error: "", listings, more: !!d?.more });
            })
            .catch(() => {
              if (!c.signal.aborted) setState({ loading: false, error: "The marketplace could not be loaded.", listings: [], more: false });
            });
          return;
        }
        setState({
          loading: false,
          error: e instanceof Error ? e.message : "The marketplace could not be loaded.",
          listings: [],
          more: false,
        });
      });
    return () => c.abort();
  }, [query, version, auth.loading, auth.signedIn]);
  return [state, setState] as const;
}

/* ---------- Icons ---------- */
const I = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;
const PlusIcon = () => (
  <svg {...I}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
const FilterIcon = () => (
  <svg {...I}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </svg>
);
const CloseIcon = () => (
  <svg {...I} width={14} height={14}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
const GridIcon = () => (
  <svg {...I}>
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="4" width="7" height="7" rx="1.5" />
    <rect x="4" y="13" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
  </svg>
);
const ListIcon = () => (
  <svg {...I}>
    <rect x="4" y="5" width="16" height="5" rx="1.5" />
    <rect x="4" y="14" width="16" height="5" rx="1.5" />
  </svg>
);
const PinIcon = () => (
  <svg {...I} width={14} height={14}>
    <path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
const EditIcon = () => (
  <svg {...I} width={14} height={14}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </svg>
);
const ChatIcon = () => (
  <svg {...I} width={14} height={14}>
    <path d="M5 4h14v12H9l-4 4z" />
  </svg>
);
const TrashIcon = () => (
  <svg {...I} width={14} height={14}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);
const SearchIcon = () => (
  <svg {...I}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
const PhotoIcon = () => (
  <svg {...I} width={13} height={13}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="11" r="2" />
    <path d="m21 16-5-5-8 8" />
  </svg>
);
const VideoIcon = () => (
  <svg {...I} width={13} height={13}>
    <rect x="3" y="6" width="13" height="12" rx="2" />
    <path d="m16 10.5 5-3v9l-5-3" />
  </svg>
);
const PlayBadge = () => (
  <svg {...I} width={22} height={22} fill="currentColor" stroke="none">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </svg>
);
const DocIcon = () => (
  <svg {...I} width={13} height={13}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </svg>
);

type View = "grid" | "list";

export default function Marketplace({ standalone = false }: { standalone?: boolean }) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const isAdmin = canUse(user, "admin");
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const query = filters.toString();
  const followed = params.get("tab") === "followed";
  const [version, setVersion] = useState(0);
  const [{ loading, error, listings, more }, setListings] = useListings(followed ? null : query, version, { loading: authLoading, signedIn: !!user });
  const [form, setForm] = useState<{ editing: Listing | null } | null>(null);
  // The listing open in the photo gallery.
  const [viewing, setViewing] = useState<Listing | null>(null);
  // The listing whose seller is being messaged (a card's "Message" button).
  const [messaging, setMessaging] = useState<Listing | null>(null);
  const [sharePack, setSharePack] = useState<{ listing: MarketplaceShareListing; justPublished: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [phoneFilters, setPhoneFilters] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches,
  );
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem("stayblz.marketView") === "list" ? "list" : "grid";
    } catch {
      return "grid";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("stayblz.marketView", view);
    } catch {
      /* View choice just isn't remembered. */
    }
  }, [view]);
  useEffect(() => {
    void import("../components/marketplace/ListingDetails");
    void import("../components/marketplace/MessageSellerDialog");
    void import("../components/marketplace/FacebookSharePack");
  }, []);

  const mine = filters.get("mine") === "1";
  const activeCount = FILTER_KEYS.filter((k) => filters.has(k)).length;

  // Location is typed, so wait for a pause before searching.
  const [location, setLocation] = useState(filters.get("location") ?? "");
  const urlLocation = filters.get("location") ?? "";
  const [keyword, setKeyword] = useState(filters.get("q") ?? "");
  const urlKeyword = filters.get("q") ?? "";
  // Back/forward or "Clear" changes the address: follow it, but keep a space being typed.
  useEffect(() => setLocation((typed) => (typed.trim() === urlLocation ? typed : urlLocation)), [urlLocation]);
  useEffect(() => {
    if (location.trim() === urlLocation) return;
    const timer = window.setTimeout(() => update({ location: location.trim() }), 350);
    return () => window.clearTimeout(timer);
  }, [location]);
  useEffect(() => setKeyword((typed) => (typed.trim() === urlKeyword ? typed : urlKeyword)), [urlKeyword]);
  useEffect(() => {
    if (keyword.trim() === urlKeyword) return;
    const timer = window.setTimeout(() => update({ q: keyword.trim() }), 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setPhoneFilters(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // The phone filter sheet closes with Escape and stops the page behind it from scrolling.
  useEffect(() => {
    if (!showFilters) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowFilters(false);
    document.addEventListener("keydown", onKey);
    const small = window.matchMedia("(max-width: 900px)").matches;
    const prev = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    if (small) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [showFilters]);

  // ?listing=<id> (the listing card in a chat) opens that listing.
  const linked = params.get("listing");
  useEffect(() => {
    if (!linked) return;
    const dropLink = () =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          next.delete("listing");
          return next;
        },
        { replace: true },
      );
    if (!/^[0-9a-f-]{36}$/i.test(linked)) return dropLink();
    const c = new AbortController();
    getListing(linked, c.signal)
      .then((l) => {
        if (c.signal.aborted) return;
        setViewing(l);
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        setActionError(
          e instanceof ApiError && e.status === 404
            ? "This listing is no longer available."
            : e instanceof Error
              ? e.message
              : "This listing couldn't be loaded.",
        );
        dropLink();
      });
    return () => c.abort();
  }, [linked]);

  function closeViewing() {
    setViewing(null);
    if (params.has("listing")) {
      const next = new URLSearchParams(params);
      next.delete("listing");
      setParams(next, { replace: true });
    }
  }

  function keepTab(next: URLSearchParams) {
    if (params.get("tab") === "followed") next.set("tab", "followed");
    return next;
  }
  function setMarketTab(nextTab: "sale" | "followed") {
    setShowFilters(false);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextTab === "followed") next.set("tab", "followed");
        else next.delete("tab");
        return next;
      },
      { replace: true },
    );
  }
  function update(changes: Record<string, string>) {
    const next = keepTab(new URLSearchParams(filters));
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }
  function clearFilters() {
    const next = keepTab(new URLSearchParams());
    if (mine) next.set("mine", "1");
    if (filters.get("sort")) next.set("sort", filters.get("sort")!);
    setLocation("");
    setParams(next, { replace: true });
  }

  async function remove(listing: Listing) {
    if (removing) return;
    const sure = await confirm({
      title: `Remove ${listing.name}?`,
      message: listing.mine
        ? "The listing is taken off the marketplace for everyone. This can't be undone."
        : `This removes ${listing.sellerName}'s listing for everyone. This can't be undone.`,
      confirmLabel: "Remove listing",
      cancelLabel: "Keep listing",
      tone: "danger",
    });
    if (!sure) return;
    setRemoving(listing.id);
    setActionError("");
    setNotice("");
    try {
      await api.post(`/api/marketplace/listings/${listing.id}/remove`);
      setListings((s) => ({
        ...s,
        listings: s.listings.filter((l) => l.id !== listing.id),
      }));
      setNotice(`${listing.name} was removed from the marketplace.`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "The listing could not be removed. Please try again.");
    } finally {
      setRemoving(null);
    }
  }

  function saved(listing: Listing, created: boolean) {
    setForm(null);
    setViewing(null);
    setActionError("");
    if (created) {
      setNotice(`${listing.name} is now listed on the marketplace.`);
      setVersion((v) => v + 1);
      setSharePack({ listing: shareFromListing(listing), justPublished: true });
      void getListing(listing.id)
        .then((full) => setSharePack({ listing: shareFromListing(full), justPublished: true }))
        .catch(() => undefined);
    } else {
      setNotice(`Changes to ${listing.name} were saved.`);
      setListings((s) => ({
        ...s,
        listings: s.listings.map((l) => (l.id === listing.id ? listing : l)),
      }));
    }
  }

  /* ---------- Summary figures for the header (from the loaded listings) ---------- */
  const prices = listings.map((l) => l.price as unknown).filter((p): p is number => typeof p === "number" && Number.isFinite(p));
  const low = prices.length ? Math.min(...prices) : undefined;
  const high = prices.length ? Math.max(...prices) : undefined;
  const yours = listings.filter((l) => l.mine).length;
  const shown = listings.filter((listing) => listingMatchesKeyword(listing, keyword) && listingMatchesLocation(listing, location));
  const stats = [
    {
      label: mine ? "Your listings" : "Horses listed",
      value: loading && !shown.length ? "—" : `${shown.length}${more ? "+" : ""}`,
    },
    {
      label: "From",
      value: low !== undefined ? formatPrice(low as Listing["price"]) : "—",
    },
    {
      label: "Up to",
      value: high !== undefined ? formatPrice(high as Listing["price"]) : "—",
    },
    {
      label: "Yours here",
      value: loading && !listings.length ? "—" : String(yours),
    },
  ];

  /* ---------- Active filter chips ---------- */
  const chips: { key: string; label: string; clear: Record<string, string> }[] = [];
  for (const f of CHOICE_FILTERS) {
    const v = filters.get(f.key);
    if (v)
      chips.push({
        key: f.key,
        label: `${f.label}: ${labelOf(f.options, v)}`,
        clear: { [f.key]: "" },
      });
  }
  for (const f of RANGE_FILTERS) {
    const min = filters.get(f.min);
    const max = filters.get(f.max);
    if (min || max)
      chips.push({
        key: f.min,
        label: `${f.label}: ${min ? labelOf(f.options, min) : "Any"} – ${max ? labelOf(f.options, max) : "Any"}`,
        clear: { [f.min]: "", [f.max]: "" },
      });
  }
  if (urlLocation)
    chips.push({
      key: "location",
      label: `Near: ${urlLocation}`,
      clear: { location: "" },
    });
  if (urlKeyword)
    chips.push({
      key: "q",
      label: `Search: ${urlKeyword}`,
      clear: { q: "" },
    });

  function range(f: (typeof RANGE_FILTERS)[number]) {
    const min = filters.get(f.min) ?? "";
    const max = filters.get(f.max) ?? "";
    return (
      <fieldset key={f.label} className="mp-field mp-range">
        <legend>{f.label}</legend>
        <div className="mp-range-row">
          <ListingSelect
            id={`mp-${f.min}`}
            label={`${f.label} from`}
            hideLabel
            placeholder="No min"
            value={min}
            className={min ? "is-set" : undefined}
            options={[
              { value: "", label: "No min" },
              ...f.options.map((o) => ({ ...o, disabled: !!max && +o.value > +max })),
            ]}
            onChange={(value) => update({ [f.min]: value })}
          />
          <span className="mp-range-sep" aria-hidden="true">
            –
          </span>
          <ListingSelect
            id={`mp-${f.max}`}
            label={`${f.label} up to`}
            hideLabel
            placeholder="No max"
            value={max}
            className={max ? "is-set" : undefined}
            options={[
              { value: "", label: "No max" },
              ...f.options.map((o) => ({ ...o, disabled: !!min && +o.value < +min })),
            ]}
            onChange={(value) => update({ [f.max]: value })}
          />
        </div>
      </fieldset>
    );
  }

  const filterPanel = (
    <aside id="mp-filters" className={`mp-filters gx-glass${showFilters ? " is-open" : ""}`} aria-label="Filter horses">
      <div className="mp-filters-head">
        <span className="mp-sheet-grip" aria-hidden="true" />
        <h2>
          <FilterIcon /> Filters
          {activeCount > 0 && <span className="mp-count-pill">{activeCount}</span>}
        </h2>
        <div className="mp-filters-head-actions">
          {activeCount > 0 && (
            <button type="button" className="mp-link" onClick={clearFilters}>
              Clear all
            </button>
          )}
          <button type="button" className="mp-icon-btn mp-sheet-only" aria-label="Close filters" onClick={() => setShowFilters(false)}>
            <CloseIcon />
          </button>
        </div>
      </div>

      <div className="mp-filters-body">
        <label className="mp-field">
          <span className="mp-field-label">Search</span>
          <span className="mp-input-icon">
            <SearchIcon />
            <input
              type="search"
              value={keyword}
              maxLength={80}
              placeholder="Horse, sire, or dam"
              onChange={(e) => setKeyword(e.target.value)}
            />
          </span>
        </label>
        <label className="mp-field">
          <span className="mp-field-label">Location</span>
          <span className="mp-input-icon">
            <SearchIcon />
            <input
              type="search"
              value={location}
              maxLength={80}
              placeholder="City, state or country"
              onChange={(e) => setLocation(e.target.value)}
            />
          </span>
        </label>
        {RANGE_FILTERS.slice(0, 1).map(range)}
        <div className="mp-divider" role="presentation" />
        {CHOICE_FILTERS.map((f) => (
          <ListingSelect
            key={f.key}
            id={`mp-${f.key}`}
            label={f.label}
            placeholder={`Any ${f.label.toLowerCase()}`}
            value={filters.get(f.key) ?? ""}
            className={`mp-field${filters.get(f.key) ? " is-set" : ""}`}
            options={[{ value: "", label: `Any ${f.label.toLowerCase()}` }, ...f.options]}
            onChange={(value) => update({ [f.key]: value })}
          />
        ))}
        <div className="mp-divider" role="presentation" />
        {RANGE_FILTERS.slice(1).map(range)}
      </div>

      <div className="mp-sheet-foot mp-sheet-only">
        <button type="button" className="mp-btn mp-btn-primary" onClick={() => setShowFilters(false)}>
          {loading ? "Updating…" : `Show ${shown.length}${more ? "+" : ""} ${shown.length === 1 ? "horse" : "horses"}`}
        </button>
      </div>
    </aside>
  );

  const page = (
    <div className="mp">
      {/* ---------- Header ---------- */}
      <header className="mp-hero gx-glass">
        <div className="mp-hero-main">
          <span className="mp-kicker">
            <span className="mp-pulse" aria-hidden="true" /> Buy &amp; sell horses
          </span>
          <h1>
            Marketplace<span>.</span>
          </h1>
          <p>
            {followed
              ? "Follow horses Stayblz members are watching, or switch back to horses for sale."
              : "Browse horses listed by Stayblz members, or list your own."}
          </p>
          <p className="mp-related"><Link to="/stallions">Stallions</Link></p>
        </div>
        {!followed && (
          <button
            type="button"
            className="mp-btn mp-btn-primary mp-add"
            onClick={() => (user ? setForm({ editing: null }) : navigate("/login", { state: { destination: "/marketplace" } }))}
          >
            <PlusIcon /> List a horse
          </button>
        )}
        {!followed && (
          <dl className="mp-stats">
            {stats.map((s) => (
              <div key={s.label} className="mp-stat">
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      <div className="mp-tabs gx-glass" role="tablist" aria-label="Marketplace">
        <button
          type="button"
          role="tab"
          id="mp-tab-sale"
          aria-selected={!followed}
          aria-controls="mp-panel-sale"
          className="mp-tab"
          onClick={() => setMarketTab("sale")}
        >
          For sale
        </button>
        <button
          type="button"
          role="tab"
          id="mp-tab-followed"
          aria-selected={followed}
          aria-controls="mp-panel-followed"
          className="mp-tab"
          onClick={() => (user ? setMarketTab("followed") : navigate("/login", { state: { destination: "/marketplace?tab=followed" } }))}
        >
          Followed horses
        </button>
      </div>

      {notice && (
        <p className="mp-alert mp-alert-ok" role="status">
          {notice}
          <button type="button" className="mp-icon-btn" aria-label="Dismiss" onClick={() => setNotice("")}>
            <CloseIcon />
          </button>
        </p>
      )}
      {actionError && (
        <p className="mp-alert mp-alert-error" role="alert">
          {actionError}
          <button type="button" className="mp-icon-btn" aria-label="Dismiss" onClick={() => setActionError("")}>
            <CloseIcon />
          </button>
        </p>
      )}

      {followed ? (
        <div id="mp-panel-followed" role="tabpanel" aria-labelledby="mp-tab-followed">
          <Suspense fallback={<p className="mp-count" role="status">Loading followed horses…</p>}>
            <FollowedHorsesTab />
          </Suspense>
        </div>
      ) : (
        <div id="mp-panel-sale" role="tabpanel" aria-labelledby="mp-tab-sale">
      {/* ---------- Toolbar ---------- */}
      <div className="mp-toolbar gx-glass">
        <div className="mp-seg" role="group" aria-label="Which listings">
          <button type="button" aria-pressed={!mine} onClick={() => update({ mine: "" })}>
            All horses
          </button>
          {user ? (
            <button type="button" aria-pressed={mine} onClick={() => update({ mine: "1" })}>
              My listings
            </button>
          ) : null}
        </div>
        <div className="mp-toolbar-right">
          <button
            type="button"
            className="mp-btn mp-filter-toggle"
            aria-expanded={showFilters}
            aria-controls="mp-filters"
            onClick={() => setShowFilters((v) => !v)}
          >
            <FilterIcon /> Filters
            {activeCount > 0 && <span className="mp-count-pill">{activeCount}</span>}
          </button>
          <div className="mp-sort">
            <span>Sort</span>
            <ListingSelect
              id="mp-sort"
              label="Sort"
              hideLabel
              value={filters.get("sort") ?? "newest"}
              options={SORTS}
              onChange={(value) =>
                update({
                  sort: value === "newest" ? "" : value,
                })
              }
            />
          </div>
          <div className="mp-seg mp-view" role="group" aria-label="Layout">
            <button type="button" aria-pressed={view === "grid"} aria-label="Grid view" title="Grid view" onClick={() => setView("grid")}>
              <GridIcon />
            </button>
            <button type="button" aria-pressed={view === "list"} aria-label="List view" title="List view" onClick={() => setView("list")}>
              <ListIcon />
            </button>
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mp-chips" aria-label="Active filters">
          {chips.map((c) => (
            <button type="button" key={c.key} className="mp-chip" onClick={() => update(c.clear)} aria-label={`Remove filter ${c.label}`}>
              {c.label} <CloseIcon />
            </button>
          ))}
          <button type="button" className="mp-link" onClick={clearFilters}>
            Clear all
          </button>
        </div>
      )}

      <div className="mp-layout">
        {phoneFilters
          ? createPortal(
              <div className="mp-filter-layer gx-layer">
                {showFilters && (
                  <button type="button" className="mp-scrim" aria-label="Close filters" tabIndex={-1} onClick={() => setShowFilters(false)} />
                )}
                {filterPanel}
              </div>,
              document.body,
            )
          : (
            <>
              {showFilters && (
                <button type="button" className="mp-scrim" aria-label="Close filters" tabIndex={-1} onClick={() => setShowFilters(false)} />
              )}
              {filterPanel}
            </>
          )}

        <section className="mp-results" aria-label="Horses for sale" aria-busy={loading}>
          {loading && !listings.length ? (
            <>
              <p className="mp-count" role="status">
                Loading horses…
              </p>
              <ul className={`mp-grid is-${view}`} aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <li key={i}>
                    <div className="mp-card mp-skeleton gx-glass">
                      <span className="mp-sk mp-sk-media" />
                      <span className="mp-sk mp-sk-line" />
                      <span className="mp-sk mp-sk-line short" />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : error ? (
            <div className="mp-empty gx-glass" role="alert">
              <span className="mp-empty-icon is-error" aria-hidden="true">
                !
              </span>
              <h3>The marketplace could not be loaded.</h3>
              <p>{error}</p>
              <button type="button" className="mp-btn" onClick={() => setVersion((v) => v + 1)}>
                Try again
              </button>
            </div>
          ) : !shown.length ? (
            <div className="mp-empty gx-glass">
              <span className="mp-empty-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              {activeCount ? (
                <>
                  <h3>No horses match these filters.</h3>
                  <p>Try a wider price, age or height range, or clear the filters.</p>
                  <button type="button" className="mp-btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                </>
              ) : mine ? (
                <>
                  <h3>You haven't listed any horses yet.</h3>
                  <p>Listings you publish appear here, where you can edit or remove them.</p>
                  <button type="button" className="mp-btn mp-btn-primary" onClick={() => setForm({ editing: null })}>
                    <PlusIcon /> List a horse
                  </button>
                </>
              ) : (
                <>
                  <h3>No horses are listed yet.</h3>
                  <p>Be the first to list a horse for sale.</p>
                  <button type="button" className="mp-btn mp-btn-primary" onClick={() => setForm({ editing: null })}>
                    <PlusIcon /> List a horse
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <p className="mp-count" role="status">
                {loading ? (
                  "Updating…"
                ) : (
                  <>
                    <strong>
                      {shown.length}
                      {more ? "+" : ""}
                    </strong>{" "}
                    {shown.length === 1 ? "horse" : "horses"}
                    {mine ? " listed by you" : " for sale"}
                  </>
                )}
              </p>
              <ul className={`mp-grid is-${view}${loading ? " is-loading" : ""}`}>
                {shown.map((l, index) => (
                  <li key={l.id}>
                    <ListingCard
                      listing={l}
                      eager={index < 2}
                      canRemove={l.mine || isAdmin}
                      busy={removing === l.id}
                      onOpen={() => setViewing(l)}
                      onMessage={() => setMessaging(l)}
                      onShare={() => setSharePack({ listing: shareFromListing(l), justPublished: false })}
                      onEdit={() => setForm({ editing: l })}
                      onRemove={() => void remove(l)}
                    />
                  </li>
                ))}
              </ul>
              {more && <p className="mp-footnote">Showing the first {shown.length} horses. Use the filters to narrow the list.</p>}
            </>
          )}
          <MarketDisclaimer className="mp-footnote" />
        </section>
      </div>
        </div>
      )}

      {viewing && !form && (
        <Suspense fallback={null}>
          <ListingDetails listing={viewing} onClose={closeViewing} onEdit={(l) => setForm({ editing: l })} />
        </Suspense>
      )}
      {messaging && !form && (
        <Suspense fallback={null}>
          <MessageSellerDialog
            listing={messaging}
            onClose={() => setMessaging(null)}
            onViewDetails={() => {
              setMessaging(null);
              setViewing(messaging);
            }}
          />
        </Suspense>
      )}
      {form && <ListingForm editing={form.editing} onClose={() => setForm(null)} onSaved={saved} />}
      {sharePack && (
        <Suspense fallback={null}>
          <FacebookSharePack
            listing={sharePack.listing}
            justPublished={sharePack.justPublished}
            onClose={() => setSharePack(null)}
          />
        </Suspense>
      )}
    </div>
  );

  if (!standalone) return page;
  return (
    <div className="landing gx-layer gx-public mp-public">
      <PublicHeader />
      <main>{page}</main>
    </div>
  );
}

function shareFromListing(listing: Listing): MarketplaceShareListing {
  const pedigree = parsePedigreeFromText(listing.description ?? "");
  const photo = listing.photoUrl || (listing.cover ? pictureUrl(listing.cover) : listing.media?.[0] ? pictureUrl(listing.media[0]) : null);
  return {
    id: listing.id,
    name: listing.name,
    sire: pedigree.sire,
    dam: pedigree.dam,
    breed: listing.breed,
    discipline: listing.discipline,
    type: listing.type,
    gender: listing.gender,
    color: listing.color,
    age: listing.age,
    heightIn: listing.heightIn,
    location: listing.location,
    description: listing.description,
    photoUrl: photo,
    price: listing.price,
  };
}

function listingPedigree(listing: Listing) {
  const parsed = parsePedigreeFromText(listing.description ?? "");
  return {
    sire: listing.sire || parsed.sire,
    dam: listing.dam || parsed.dam,
    damSire: listing.damSire || "",
  };
}

function ListingCard({
  listing: l,
  eager = false,
  canRemove,
  busy,
  onOpen,
  onMessage,
  onShare,
  onEdit,
  onRemove,
}: {
  listing: Listing;
  eager?: boolean;
  canRemove: boolean;
  busy: boolean;
  onOpen: () => void;
  onMessage: () => void;
  onShare: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const coat = COAT[l.color] ?? COAT.other;
  const listed = new Date(l.createdAt);
  const validDate = Number.isFinite(listed.getTime());
  const seller = l.mine ? "You" : l.sellerName;
  const picture = cardThumbUrl(l.photoUrl || (l.cover ? pictureUrl(l.cover) : null));
  const media = l.photoCount + l.videoCount;
  return (
    <article className={`mp-card gx-glass${busy ? " is-busy" : ""}`} aria-label={`${l.name}, ${formatPrice(l.price)}`}>
      <button
        type="button"
        className={`mp-media mkm-card-media${l.cover || l.photoUrl ? " has-photo" : ""}`}
        onClick={onOpen}
        aria-label={`View ${l.name}${media ? `: ${l.photoCount} ${l.photoCount === 1 ? "photo" : "photos"}, ${l.videoCount} ${l.videoCount === 1 ? "video" : "videos"}` : ""}`}
      >
        {l.cover || l.photoUrl ? (
          <>
            {picture ? (
              <img className="mkm-card-img" src={picture} alt="" width={640} height={480} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : "low"} />
            ) : (
              <span className="mkm-card-img mkm-card-noposter" aria-hidden="true" />
            )}
            {l.cover?.kind === "video" && (
              <span className="mkm-card-play" aria-hidden="true">
                <PlayBadge />
              </span>
            )}
          </>
        ) : (
          <>
            <span className="mp-media-grid" aria-hidden="true" />
            <HorsePortrait coat={coat.coat} mane={coat.mane} blaze={coat.blaze} size={84} title={l.name} />
          </>
        )}
        <span className="mp-media-badges">
          <span className="mp-type" title={labelOf(TYPES, l.type)}>{labelOf(TYPES, l.type)}</span>
          {l.mine && <span className="mp-mine">Your listing</span>}
        </span>
        {l.featured && <span className="mp-featured">Featured</span>}
        {(media > 0 || l.documentCount > 0) && (
          <span className="mkm-card-counts" aria-hidden="true">
            {l.photoCount > 0 && (
              <span>
                <PhotoIcon /> {l.photoCount}
              </span>
            )}
            {l.videoCount > 0 && (
              <span>
                <VideoIcon /> {l.videoCount}
              </span>
            )}
            {l.documentCount > 0 && (
              <span>
                <DocIcon /> {l.documentCount}
              </span>
            )}
          </span>
        )}
      </button>

      <div className="mp-card-body">
        <div className="mp-card-title">
          <h3>
            <button type="button" className="mkm-title-btn" onClick={onOpen}>
              {l.name}
            </button>
          </h3>
          <strong className="mp-price">{formatPrice(l.price)}</strong>
        </div>
        <HorsePedigreeLine horse={listingPedigree(l)} />
        <p className="mp-loc">
          <PinIcon /> {l.location}
        </p>
        <p className="mp-tags">
          <span>{labelOf(BREEDS, l.breed)}</span>
          <span>{labelOf(DISCIPLINES, l.discipline)}</span>
        </p>
        <dl className="mp-facts">
          <div>
            <dt>Gender</dt>
            <dd>{labelOf(GENDERS, l.gender)}</dd>
          </div>
          <div>
            <dt>Color</dt>
            <dd>
              <span className="mp-swatch" style={{ background: coat.coat }} aria-hidden="true" />
              {labelOf(COLORS, l.color)}
            </dd>
          </div>
          <div>
            <dt>Age</dt>
            <dd>{formatAge(l.age)}</dd>
          </div>
          <div>
            <dt>Height</dt>
            <dd>{formatHands(l.heightIn)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mp-card-foot">
        <span className="mp-seller">
          <span className="mp-seller-avatar" aria-hidden="true">
            {(seller ?? "?").charAt(0).toUpperCase()}
          </span>
          <span className="mp-seller-copy">
            <span className="mp-seller-name">
              {l.mine ? (
                "Listed by you"
              ) : (
                <>
                  Listed by <b>{l.sellerName}</b>
                </>
              )}
            </span>
            {validDate && (
              <small>
                <time dateTime={l.createdAt}>
                  {fmtDate(listed)}
                </time>
              </small>
            )}
          </span>
        </span>
        <span className="mp-card-actions">
          {!l.mine && (
            <button
              type="button"
              className="mp-btn mp-message-btn"
              onClick={onMessage}
              disabled={busy}
              aria-label={`Message ${l.sellerName} about ${l.name}`}
            >
              <ChatIcon /> Message
            </button>
          )}
          <button
            type="button"
            className="mp-btn"
            onClick={onShare}
            disabled={busy}
            aria-label={`Share ${l.name} to Facebook`}
          >
            Share to Facebook
          </button>
          {l.mine && (
            <button type="button" className="mp-icon-btn" onClick={onEdit} disabled={busy} aria-label={`Edit ${l.name}`} title="Edit">
              <EditIcon />
            </button>
          )}
          {canRemove && (
            <button
              type="button"
              className="mp-icon-btn mp-danger"
              onClick={onRemove}
              disabled={busy}
              aria-label={busy ? `Removing ${l.name}` : `Remove ${l.name}`}
              title={busy ? "Removing…" : "Remove"}
            >
              <TrashIcon />
            </button>
          )}
        </span>
      </footer>
    </article>
  );
}
