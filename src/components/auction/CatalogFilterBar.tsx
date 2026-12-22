import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CATALOG_SORTS,
  SALE_STATUS_OPTIONS,
  catalogFilterChips,
  clearCatalogFilters,
  toggleValue,
  toggleYear,
  type CatalogFacets,
  type CatalogFilterState,
  type CatalogSort,
  type FacetOption,
  type SaleStatusFilter,
} from "./catalogFilters";

export function CatalogToolbar({
  query,
  onQuery,
  filterCount,
  onOpenFilters,
  shortlistOn,
  shortlistCount,
  onShortlist,
  sort,
  onSort,
}: {
  query: string;
  onQuery: (value: string) => void;
  filterCount: number;
  onOpenFilters: () => void;
  shortlistOn: boolean;
  shortlistCount: number;
  onShortlist: () => void;
  sort: CatalogSort;
  onSort: (sort: CatalogSort) => void;
}) {
  const searchId = useId();
  return (
    <div className="lc-toolbar">
      <div className="lc-search">
        <label className="lc-search-label" htmlFor={searchId}>Search hips</label>
        <div className="lc-search-field">
          <input
            id={searchId}
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Hip, sire, dam, or consignor"
            autoComplete="off"
          />
          {query ? (
            <button type="button" className="lc-search-clear" onClick={() => onQuery("")} aria-label="Clear search">
              ×
            </button>
          ) : null}
        </div>
      </div>
      <div className="lc-toolbar-actions">
        <button type="button" className={`lc-tool-btn${filterCount ? " is-on" : ""}`} onClick={onOpenFilters}>
          {filterCount ? `Filters · ${filterCount}` : "Filters"}
        </button>
        <button type="button" className={`lc-tool-btn${shortlistOn ? " is-on" : ""}`} aria-pressed={shortlistOn} onClick={onShortlist}>
          Shortlist ({shortlistCount})
        </button>
        <CatalogSortMenu sort={sort} onSort={onSort} />
      </div>
    </div>
  );
}

export function CatalogFilterChips({
  filters,
  onChange,
  onClear,
}: {
  filters: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
  onClear: () => void;
}) {
  const chips = catalogFilterChips(filters);
  if (!chips.length) return null;
  return (
    <div className="lc-chips" aria-label="Active filters">
      {chips.map((chip) => (
        <button key={chip.key} type="button" className="lc-chip" onClick={() => onChange(chip.clear(filters))}>
          {chip.label} ×
        </button>
      ))}
      <button type="button" className="lc-chip-clear" onClick={onClear}>Clear all</button>
    </div>
  );
}

export function CatalogFilterSheet({
  open,
  facets,
  filters,
  matchCount,
  loading,
  onChange,
  onClose,
  readable = false,
}: {
  open: boolean;
  facets: CatalogFacets;
  filters: CatalogFilterState;
  matchCount: number;
  loading: boolean;
  onChange: (next: CatalogFilterState) => void;
  onClose: () => void;
  readable?: boolean;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const theme = document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const sheet = (
    <div className={readable ? "lc-filter-backdrop gx-layer is-readable" : "lc-filter-backdrop gx-layer"} data-theme={theme} onMouseDown={onClose}>
      <div
        className="lc-filter-sheet gx-glass"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="lc-filter-head">
          <div>
            <p className="sl-kicker">Sale catalog</p>
            <h2 id={titleId}>Filter catalog</h2>
          </div>
          <button type="button" className="sl-close" onClick={onClose}>Close</button>
        </header>
        <div className="lc-filter-body">
          {loading ? <p role="status">Loading every hip in this sale…</p> : null}
          <FacetPicker label="Sire" options={facets.sires} selected={filters.sires} onToggle={(value) => onChange({ ...filters, sires: toggleValue(filters.sires, value) })} />
          <FacetPicker label="Dam" options={facets.dams} selected={filters.dams} onToggle={(value) => onChange({ ...filters, dams: toggleValue(filters.dams, value) })} />
          {facets.hasDamsire ? (
            <FacetPicker label="Broodmare Sire" options={facets.damsires} selected={filters.damsires} onToggle={(value) => onChange({ ...filters, damsires: toggleValue(filters.damsires, value) })} />
          ) : null}
          {facets.hasCoveringSire ? (
            <FacetPicker label="Covering Sire" options={facets.coveringSires} selected={filters.coveringSires} onToggle={(value) => onChange({ ...filters, coveringSires: toggleValue(filters.coveringSires, value) })} />
          ) : null}
          <FacetPicker label="Consignor" options={facets.consignors} selected={filters.consignors} onToggle={(value) => onChange({ ...filters, consignors: toggleValue(filters.consignors, value) })} />
          <PillGroup
            label="Sex"
            options={facets.sexes}
            selected={filters.sexes}
            onToggle={(value) => onChange({ ...filters, sexes: toggleValue(filters.sexes, value) })}
          />
          <PillGroup
            label="Foaling Year"
            options={facets.years}
            selected={filters.years.map(String)}
            onToggle={(value) => onChange({ ...filters, years: toggleYear(filters.years, Number(value)) })}
          />
          {facets.hasSession ? (
            <PillGroup
              label="Session"
              options={facets.sessions}
              selected={filters.sessions}
              onToggle={(value) => onChange({ ...filters, sessions: toggleValue(filters.sessions, value) })}
            />
          ) : null}
          <div className="lc-filter-block">
            <p className="lc-filter-label">Sale Status</p>
            <div className="lc-filter-pills" role="group" aria-label="Sale Status">
              {SALE_STATUS_OPTIONS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={filters.status === item.id ? "is-on" : undefined}
                  aria-pressed={filters.status === item.id}
                  onClick={() => onChange({ ...filters, status: item.id as SaleStatusFilter })}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <footer className="lc-filter-foot">
          <button type="button" className="lc-tool-btn" onClick={() => onChange(clearCatalogFilters(filters))}>Clear all</button>
          <button type="button" className="lc-filter-cta" onClick={onClose}>
            Show {matchCount.toLocaleString("en-US")} {matchCount === 1 ? "hip" : "hips"}
          </button>
        </footer>
      </div>
    </div>
  );
  return createPortal(sheet, document.body);
}

function FacetPicker({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: FacetOption[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.label.toLowerCase().includes(needle));
  }, [options, query]);
  if (!options.length) return null;
  return (
    <div className="lc-filter-block">
      <label className="lc-filter-label" htmlFor={searchId}>{label}</label>
      <input
        id={searchId}
        className="lc-facet-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Search ${label.toLowerCase()}`}
        autoComplete="off"
      />
      <div className="lc-facet-list" role="group" aria-label={label}>
        {shown.map((option) => {
          const on = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={on ? "is-on" : undefined}
              aria-pressed={on}
              onClick={() => onToggle(option.value)}
            >
              <span>{option.label}</span>
              <span className="lc-facet-count">({option.count.toLocaleString("en-US")})</span>
            </button>
          );
        })}
        {shown.length === 0 ? <p className="lc-facet-empty">No {label.toLowerCase()} matches that search.</p> : null}
      </div>
    </div>
  );
}

function PillGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: FacetOption[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  if (!options.length) return null;
  return (
    <div className="lc-filter-block">
      <p className="lc-filter-label">{label}</p>
      <div className="lc-filter-pills" role="group" aria-label={label}>
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <button key={option.value} type="button" className={on ? "is-on" : undefined} aria-pressed={on} onClick={() => onToggle(option.value)}>
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CatalogSortMenu({ sort, onSort }: { sort: CatalogSort; onSort: (sort: CatalogSort) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = CATALOG_SORTS.find((item) => item.id === sort) ?? CATALOG_SORTS[0];

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`lc-sort${open ? " is-open" : ""}`} ref={root}>
      <button
        type="button"
        className="lc-tool-btn lc-sort-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Sort: ${current.label}`}
        onClick={() => setOpen((value) => !value)}
      >
        {current.label}
      </button>
      {open ? (
        <ul id={listId} className="lc-sort-menu gx-glass" role="listbox" aria-label="Sort hips">
          {CATALOG_SORTS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={item.id === sort}
                onClick={() => {
                  onSort(item.id);
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
