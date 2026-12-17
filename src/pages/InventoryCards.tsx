import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fmtDay } from "../appTime";
import HorseEditor from "../components/HorseEditor";
import { HorseCard, Icon } from "../components/community/ui";
import type { Horse, HorseSex, HorseStatus } from "../components/community/api";
import { stablePhotoUrl } from "../components/stablePhoto";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem } from "../types";
import "../components/community/community-glass.css";
import "../components/stable-glass.css";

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
    foaledYear: item.age > 0 ? new Date().getFullYear() - item.age : null,
    color: "",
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
export default function InventoryCards() {
  const api = useStableApi();
  const { active: stable } = useWorkspace();
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [params, setParams] = useSearchParams();
  const requested = params.get("filter");
  const filter: Filter = FILTERS.some((item) => item.id === requested) ? (requested as Filter) : "all";
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
  const canEdit = stable?.role === "owner" || stable?.role === "manager";

  useEffect(() => {
    if (params.get("new") !== "1" || !canEdit) return;
    setEditing("new");
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, canEdit, setParams]);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api
      .get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data.items)) throw Error("Inventory response was invalid.");
        if (!controller.signal.aborted) setItems(data.items);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load inventory.");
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

  const current = FILTERS.find((item) => item.id === filter)?.label ?? "All";

  return (
    <div className="cm sg-inventory-cards">
      <header className="page-head">
        <div className="eyebrow">Horse records</div>
        <h1>Inventory</h1>
        <p className="sub">Every horse in this stable, in the same cards as My horses.</p>
      </header>
      <div className="sg-inventory-tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, breed, status, client…"
          aria-label="Search inventory"
        />
        <button type="button" className="sg-filter-open" aria-expanded={sheet} onClick={() => setSheet(true)}>
          Filter · {current}
        </button>
        {canEdit && (
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => setEditing("new")}>
            <Icon.Plus /> Add horse
          </button>
        )}
        <span className="count">{filtered.length} of {items?.length ?? 0} records</span>
      </div>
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
      {items === null && !error ? <p className="loading">Loading inventory…</p> : null}
      {items && !filtered.length ? (
        <p className="empty">
          {!items.length
            ? "No horses registered yet."
            : query.trim()
              ? `No records match “${query}”.`
              : "No horses in this filter."}
        </p>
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
            }}
          />
        ))}
      </div>
      {sheet && (
        <div className="sg-filter-sheet" role="dialog" aria-modal="true" aria-label="Filter horses">
          <button type="button" className="sg-filter-scrim" aria-label="Close filters" onClick={() => setSheet(false)} />
          <div className="sg-filter-panel gx-glass">
            <h2>Filter</h2>
            <div className="sg-filter-row" role="group" aria-label="Filter horses">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="sg-filter-chip"
                  aria-pressed={filter === item.id}
                  onClick={() => {
                    choose(item.id);
                    setSheet(false);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button type="button" className="cm-btn" onClick={() => setSheet(false)}>Done</button>
          </div>
        </div>
      )}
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
