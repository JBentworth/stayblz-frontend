import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fmtDay } from "../appTime";
import HorseEditor from "../components/HorseEditor";
import { HorseCard, Icon } from "../components/community/ui";
import type { Horse, HorseSex, HorseStatus } from "../components/community/api";
import { stablePhotoUrl } from "../components/stablePhoto";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem } from "../types";
import { inventoryVisitKey, peekVisit, rememberVisit } from "../visitCache";
import { inventoryLinkLabel } from "../inventory/inventoryLinkLabel";
import { foalingYearFromRacingAge } from "../share/racingAge";
import "../components/community/community-glass.css";
import "../components/stable-glass.css";
import "../inventory/link-my-horses.css";

type Filter = "all" | "active" | "retired" | "client" | "stable";

const FILTER_KEY = "stayblz.inventory.filter";

export function inventoryReturn(): string {
  let filter = "";
  try {
    filter = sessionStorage.getItem(FILTER_KEY) ?? "";
  } catch {
    filter = "";
  }
  return filter && filter !== "all" ? `/inventory?filter=${encodeURIComponent(filter)}` : "/inventory";
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "retired", label: "Retired" },
  { id: "client", label: "Client horses" },
  { id: "stable", label: "Stable-owned" },
];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const SEX: Record<string, HorseSex> = {
  colt: "colt",
  filly: "filly",
  mare: "mare",
  stallion: "stallion",
  gelding: "gelding",
  ridgling: "ridgling",
};

function toneOf(status: string): HorseStatus {
  const key = status.trim().toLowerCase();
  if (key === "in training" || key === "training") return "training";
  if (key === "resting") return "resting";
  if (key === "injured") return "injured";
  if (key === "retired") return "retired";
  if (key === "for sale" || key === "for_sale") return "for_sale";
  if (key === "breeding") return "breeding";
  return "racing";
}

function asHorse(item: InventoryItem): Horse {
  const sex = SEX[item.sex.trim().toLowerCase()] ?? "";
  return {
    id: item.id,
    ownerId: "",
    name: item.horseName,
    breed: item.breed,
    sex,
    foaledYear: foalingYearFromRacingAge(item.age),
    color: item.coatColor || "",
    sire: item.sire ?? "",
    dam: item.dam ?? "",
    damSire: item.damSire ?? "",
    status: toneOf(item.status),
    trainer: "",
    location: "",
    description: "",
    coverImageId: null,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
    mine: false,
    createdAt: item.acquiredAt || "",
    updatedAt: item.acquiredAt || "",
  };
}

function moneyLabel(cents: number) {
  return cents > 0 ? usd.format(cents) : "";
}

/** Stable inventory in the same card grid as My horses. */
export default function InventoryCards({
  listVersion = 0,
  linkNotice = "",
  myHorseCount = null,
  onLinkHorses,
}: {
  listVersion?: number;
  linkNotice?: string;
  myHorseCount?: number | null;
  onLinkHorses?: () => void;
}) {
  const api = useStableApi();
  const { active: stable } = useWorkspace();
  const cacheKey = stable?.id ? inventoryVisitKey(stable.id) : "";
  const [items, setItems] = useState<InventoryItem[] | null>(() => (cacheKey ? peekVisit<InventoryItem[]>(cacheKey) ?? null : null));
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [params, setParams] = useSearchParams();
  const requested = params.get("filter");
  const filter: Filter = FILTERS.some((item) => item.id === requested) ? (requested as Filter) : "all";
  const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
  const canEdit = stable?.role === "owner" || stable?.role === "manager";

  useEffect(() => {
    if (listVersion) setAttempt((n) => n + 1);
  }, [listVersion]);

  useEffect(() => {
    const controller = new AbortController();
    const held = cacheKey ? peekVisit<InventoryItem[]>(cacheKey) : undefined;
    if (held) setItems(held);
    setError("");
    api
      .get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data.items)) throw Error("Inventory response was invalid.");
        if (!controller.signal.aborted) {
          if (cacheKey) rememberVisit(cacheKey, data.items);
          setItems(data.items);
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted && !held) setError(reason instanceof Error ? reason.message : "Could not load inventory.");
      });
    return () => controller.abort();
  }, [api, attempt]);

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, filter);
    } catch {
      /* The list still works without remembering the filter. */
    }
  }, [filter]);

  function choose(next: Filter) {
    const query = new URLSearchParams(params);
    if (next === "all") query.delete("filter");
    else query.set("filter", next);
    setParams(query, { replace: true });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((item) => {
      if (filter === "active" && item.status.trim().toLowerCase() !== "active") return false;
      if (filter === "retired" && item.status.trim().toLowerCase() !== "retired") return false;
      if (filter === "client" && item.ownership !== "client") return false;
      if (filter === "stable" && item.ownership === "client") return false;
      if (!q) return true;
      return [item.horseName, item.breed, item.status, item.stable, item.sex, item.clientName ?? "", item.sire ?? "", item.dam ?? ""].some((value) =>
        value.toLowerCase().includes(q),
      );
    });
  }, [filter, items, query]);

  const searching = !!query.trim() || filter !== "all";
  const clearFilters = () => {
    setQuery("");
    choose("all");
  };

  return (
    <div className="cm sg-inventory-cards">
      <header className="page-head">
        <div className="eyebrow">Horse records</div>
        <h1>Horses</h1>
        <p className="sub">
          {items ? `${items.length} barn ${items.length === 1 ? "horse" : "horses"}` : "Barn horses"} for this stable, in the same cards as My horses.
        </p>
      </header>
      <div className="sg-inventory-tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, breed, status, client…"
          aria-label="Search inventory"
        />
        {canEdit && (
          <div className="sg-inventory-actions">
            <button type="button" className="cm-btn cm-btn-primary" onClick={() => setEditing("new")}>
              <Icon.Plus /> Add horse
            </button>
            {onLinkHorses && (
              <button type="button" className="cm-btn inventory-link" onClick={onLinkHorses}>
                {myHorseCount && myHorseCount > 0 ? `Link from your ${myHorseCount} horse${myHorseCount === 1 ? "" : "s"}` : "Link from My horses"}
              </button>
            )}
          </div>
        )}
        <span className="count">{filtered.length} of {items?.length ?? 0} records</span>
      </div>
      {linkNotice ? <p className="inv-link-notice" role="status">{linkNotice}</p> : null}
      <div className="sg-filter-row" role="group" aria-label="Filter horses">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className="sg-filter-chip" aria-pressed={filter === item.id} onClick={() => choose(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {error && (
        <p className="cm-error" role="alert">
          {error} <button type="button" className="cm-btn" onClick={() => setAttempt((n) => n + 1)}>Retry inventory</button>
        </p>
      )}
      {items === null && !error ? (
        <div className="sg-inv-skel" role="status" aria-label="Loading inventory">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} />
          ))}
        </div>
      ) : null}
      {items && !filtered.length ? (
        <div className="empty">
          {searching ? (
            <>
              <p>No horses match your search</p>
              <button type="button" className="cm-btn" onClick={clearFilters}>
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p>{myHorseCount && myHorseCount > 0 ? `No barn horses yet. Link from your ${myHorseCount} horse${myHorseCount === 1 ? "" : "s"}.` : "No horses registered yet."}</p>
              {onLinkHorses && myHorseCount && myHorseCount > 0 ? (
                <button type="button" className="cm-btn cm-btn-primary inventory-link" onClick={onLinkHorses}>
                  Link from your {myHorseCount} horse{myHorseCount === 1 ? "" : "s"}
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      <div className="cm-grid">
        {filtered.map((item) => (
          <HorseCard
            key={item.id}
            horse={asHorse(item)}
            photoUrl={item.photoVersion ? stablePhotoUrl(item.id, item.photoVersion) : null}
            profileTo={`/inventory/${item.id}`}
            showOwnerTools={canEdit}
            onEdit={canEdit ? () => setEditing(item) : undefined}
            trainer={{
              owner: item.ownership === "client" ? item.clientName || "Name not added" : "This stable",
              client: item.ownership === "client",
              stable: item.stable,
              statusLabel: item.status,
              acquired: item.acquiredAt ? fmtDay(item.acquiredAt) : "",
              valueLabel: moneyLabel(item.valueUsd),
              linkedLabel: inventoryLinkLabel(item) ?? undefined,
            }}
          />
        ))}
      </div>
      {editing && (
        <HorseEditor
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
      {canEdit ? null : <p className="sg-view-note">You can look through this stable. Editing records stays with the stable owner or manager.</p>}
      <p className="sg-back-note"><Link to="/account/horses">My horses</Link> stays your own list.</p>
    </div>
  );
}
