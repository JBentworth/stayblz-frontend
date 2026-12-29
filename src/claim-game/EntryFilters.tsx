import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { OptionalClaimFilter, RaceKind, RaceKindCounts, RaceSex, RaceSignal, RaceSort } from "./raceEntryRules";
import { MIN_SCORE_STEP, OPTIONAL_CLAIM_FILTERS, RACE_PAGE_SIZES, RACE_SEXES, RACE_SIGNALS, clampMinScore, minScoreReadout, type RacePageSize } from "./raceEntryRules";

export const RACE_SORTS: { id: RaceSort; label: string }[] = [
  { id: "hottest", label: "Hottest claims first" },
  { id: "date", label: "Race date" },
  { id: "price", label: "Claim price" },
];

const RACE_CHOICES: { id: RaceKind; label: string }[] = [
  { id: "", label: "Any race" },
  { id: "claiming", label: "Claiming only" },
  { id: "open", label: "Non-claiming" },
];

function shellTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function moneyDigits(raw: string): number | null {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (!digits) return null;
  return Number(digits);
}

function moneyText(value: number | null): string {
  return value == null ? "" : value.toLocaleString("en-US");
}

function BarMenu({
  label,
  value,
  options,
  open,
  onToggle,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  open: boolean;
  onToggle: () => void;
  onChange: (id: string) => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [box, setBox] = useState({ top: 0, left: 0, width: 220 });
  const current = options.find((option) => option.id === value)?.label ?? value;

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const estimated = Math.min(options.length * 48 + 16, 280);
      let top = rect.bottom + 6;
      if (top + estimated > window.innerHeight - 8) top = Math.max(8, rect.top - estimated - 6);
      setBox({ top, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onToggle();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onToggle();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onToggle]);

  return (
    <div className={`cg-bar-menu cg-entries-${label === "Sort" ? "sort" : "page"}`}>
      <button
        ref={buttonRef}
        type="button"
        className="cg-bar-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={onToggle}
      >
        <span className="cg-micro">{label}</span>
        <span className="cg-bar-value">{current}</span>
        <i className="cg-chevron" aria-hidden="true" />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              className="cg-bar-list gx-glass gx-layer"
              data-theme={shellTheme()}
              role="listbox"
              aria-label={label}
              style={{ top: box.top, left: box.left, width: box.width }}
            >
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={option.id === value}
                  onClick={() => onChange(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function OptionalClaimToggle({
  value,
  onChange,
}: {
  value: OptionalClaimFilter;
  onChange: (value: OptionalClaimFilter) => void;
}) {
  return (
    <div className="cg-optional-toggle" role="radiogroup" aria-label="Optional claimers">
      {OPTIONAL_CLAIM_FILTERS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          className="cg-optional-tab"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function MinScoreSlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const readout = minScoreReadout(value);
  return (
    <div className="cg-score-slider">
      <div className="cg-score-slider-head">
        <label className="cg-micro" htmlFor="cg-min-score">Minimum Score</label>
        <span className="cg-score-readout" aria-live="polite">{readout}</span>
        <button
          type="button"
          className="cg-score-reset"
          onClick={() => onChange(0)}
          disabled={value <= 0}
        >
          Reset
        </button>
      </div>
      <input
        id="cg-min-score"
        type="range"
        min={0}
        max={100}
        step={MIN_SCORE_STEP}
        value={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={readout}
        aria-label="Minimum Score"
        onChange={(event) => onChange(clampMinScore(Number(event.target.value)))}
      />
    </div>
  );
}

export function EntriesToolbar({
  activeCount,
  sort,
  pageSize,
  summary,
  onOpen,
  onSort,
  onPageSize,
  onClear,
  filtersOpen,
}: {
  activeCount: number;
  sort: RaceSort;
  pageSize: RacePageSize;
  summary: string[];
  onOpen: () => void;
  onSort: (sort: RaceSort) => void;
  onPageSize: (size: RacePageSize) => void;
  onClear: () => void;
  filtersOpen: boolean;
}) {
  const [menu, setMenu] = useState<"" | "sort" | "page">("");
  const pageOptions = RACE_PAGE_SIZES.map((size) => ({ id: String(size), label: String(size) }));

  return (
    <>
      <div className="cg-entries-bar">
        <button
          type="button"
          className={`cg-entries-filters-btn${activeCount ? " is-on" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={filtersOpen}
          onClick={() => {
            setMenu("");
            onOpen();
          }}
        >
          <span>Filters</span>
          {activeCount ? <span className="cg-filter-badge">{activeCount}</span> : null}
        </button>
        <BarMenu
          label="Sort"
          value={sort}
          options={RACE_SORTS}
          open={menu === "sort"}
          onToggle={() => setMenu((current) => (current === "sort" ? "" : "sort"))}
          onChange={(id) => {
            onSort(id as RaceSort);
            setMenu("");
          }}
        />
        <BarMenu
          label="Per page"
          value={String(pageSize)}
          options={pageOptions}
          open={menu === "page"}
          onToggle={() => setMenu((current) => (current === "page" ? "" : "page"))}
          onChange={(id) => {
            const size = RACE_PAGE_SIZES.find((item) => String(item) === id) ?? 15;
            onPageSize(size);
            setMenu("");
          }}
        />
      </div>
      {summary.length ? (
        <div className="cg-entries-summary" aria-label="Active filters">
          <p>{summary.join(" · ")}</p>
          <button type="button" onClick={onClear}>
            Clear all
          </button>
        </div>
      ) : null}
    </>
  );
}

function SheetSection({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = useId();
  return (
    <section className={`cg-acc${open ? " is-open" : ""}`}>
      <button type="button" className="cg-acc-toggle" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="cg-micro">{title}</span>
        <i className="cg-chevron" aria-hidden="true" />
      </button>
      {open ? (
        <div id={panelId} className="cg-acc-body">
          {children}
        </div>
      ) : null}
    </section>
  );
}

function Choices({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string; count?: number }[];
  onChange: (id: string) => void;
}) {
  return (
    <div className="cg-field">
      <span className="cg-micro">{label}</span>
      <div className="cg-choice-list" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            role="radio"
            className="cg-choice"
            aria-checked={value === option.id}
            onClick={() => onChange(option.id)}
          >
            <span className="cg-choice-mark" aria-hidden="true" />
            <span className="cg-choice-label">{option.label}</span>
            {option.count != null ? <span className="cg-choice-count">{option.count.toLocaleString("en-US")}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function DropList({
  label,
  display,
  open,
  onToggle,
  children,
}: {
  label: string;
  display: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const listId = useId();
  return (
    <div className="cg-field">
      <span className="cg-micro">{label}</span>
      <button type="button" className="cg-drop-btn" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={`${label}, ${display}`} onClick={onToggle}>
        <span>{display}</span>
        <i className="cg-chevron" aria-hidden="true" />
      </button>
      {open ? (
        <div id={listId} className="cg-drop-menu" role="listbox" aria-label={label}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

function toggleValue<T extends string>(selected: T[], id: T, order: T[]): T[] {
  const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  return order.filter((item) => next.includes(item));
}

function MultiChoices<T extends string>({
  label,
  anyLabel,
  selected,
  options,
  onChange,
}: {
  label: string;
  anyLabel: string;
  selected: T[];
  options: { id: T; label: string }[];
  onChange: (next: T[]) => void;
}) {
  const order = options.map((option) => option.id);
  return (
    <div className="cg-field">
      <span className="cg-micro">{label}</span>
      <div className="cg-choice-list" role="group" aria-label={label}>
        <button type="button" className="cg-choice is-toggle" aria-pressed={selected.length === 0} onClick={() => onChange([])}>
          <span className="cg-choice-mark" aria-hidden="true" />
          <span className="cg-choice-label">{anyLabel}</span>
        </button>
        {options.map((option) => {
          const on = selected.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              className="cg-choice is-toggle"
              aria-pressed={on}
              onClick={() => onChange(toggleValue(selected, option.id, order))}
            >
              <span className="cg-choice-mark" aria-hidden="true" />
              <span className="cg-choice-label">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Option({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" role="option" aria-selected={selected} onClick={onSelect}>
      {children}
    </button>
  );
}

export function FiltersDrawer({
  open,
  counting,
  total,
  track,
  date,
  race,
  minClaim,
  maxClaim,
  sire,
  sexes,
  signals,
  tracks,
  dates,
  sires,
  raceCounts,
  onTrack,
  onDate,
  onRace,
  onMinClaim,
  onMaxClaim,
  onSire,
  onSexes,
  onSignals,
  onClear,
  onApply,
}: {
  open: boolean;
  counting: boolean;
  total: number;
  track: string;
  date: string;
  race: RaceKind;
  minClaim: number | null;
  maxClaim: number | null;
  sire: string;
  sexes: RaceSex[];
  signals: RaceSignal[];
  tracks: string[];
  dates: { value: string; label: string }[];
  sires: string[];
  raceCounts: RaceKindCounts | null;
  onTrack: (value: string) => void;
  onDate: (value: string) => void;
  onRace: (value: RaceKind) => void;
  onMinClaim: (value: number | null) => void;
  onMaxClaim: (value: number | null) => void;
  onSire: (value: string) => void;
  onSexes: (value: RaceSex[]) => void;
  onSignals: (value: RaceSignal[]) => void;
  onClear: () => void;
  onApply: () => void;
}) {
  const titleId = useId();
  const copyId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<"" | "track" | "date" | "sire">("");
  const closeAction = useRef(onApply);
  closeAction.current = onApply;
  const [sections, setSections] = useState({ race: true, pedigree: true });
  const [menu, setMenu] = useState<"" | "track" | "date" | "sire">("");
  const [sireQuery, setSireQuery] = useState("");
  menuRef.current = menu;

  useEffect(() => {
    if (!open) return;
    setMenu("");
    setSireQuery("");
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (menuRef.current) {
        setMenu("");
        return;
      }
      closeAction.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  const dateLabel = dates.find((item) => item.value === date)?.label || "Any date";
  const needle = sireQuery.trim().toLowerCase();
  const shownSires = sires.filter((name) => !needle || name.toLowerCase().includes(needle));
  const raceOptions = RACE_CHOICES.map((choice) => ({
    ...choice,
    count: raceCounts ? raceCounts[choice.id === "" ? "any" : choice.id === "claiming" ? "claiming" : "open"] : undefined,
  }));
  const showLabel = counting ? "Counting horses…" : `Show ${total.toLocaleString("en-US")} ${total === 1 ? "horse" : "horses"}`;

  return createPortal(
    <div className="cg-filter-root gx-layer" data-theme={shellTheme()}>
      <div className="cg-filter-scrim" onMouseDown={onApply} />
      <div className="cg-filter-drawer gx-glass" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={copyId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="cg-filter-head">
          <div className="cg-filter-head-copy">
            <p className="cg-micro">Claim Game</p>
            <h2 id={titleId}>Filters</h2>
            <p id={copyId} className="cg-copy">Narrow the entries without leaving the list</p>
          </div>
          <button ref={closeRef} type="button" className="cg-filter-x" aria-label="Close" onClick={onApply}>
            ×
          </button>
        </header>
        <div className="cg-filter-body">
          <SheetSection title="Race & Track" open={sections.race} onToggle={() => setSections((current) => ({ ...current, race: !current.race }))}>
            <DropList label="Track" display={track || "Any track"} open={menu === "track"} onToggle={() => setMenu((current) => (current === "track" ? "" : "track"))}>
              <Option selected={track === ""} onSelect={() => { onTrack(""); setMenu(""); }}>Any track</Option>
              {tracks.length === 0 ? <p className="cg-drop-empty">No tracks on this board yet.</p> : null}
              {tracks.map((name) => (
                <Option key={name} selected={track === name} onSelect={() => { onTrack(name); setMenu(""); }}>{name}</Option>
              ))}
            </DropList>
            <DropList label="Race Date" display={date ? dateLabel : "Any date"} open={menu === "date"} onToggle={() => setMenu((current) => (current === "date" ? "" : "date"))}>
              <Option selected={date === ""} onSelect={() => { onDate(""); setMenu(""); }}>Any date</Option>
              {dates.length === 0 ? <p className="cg-drop-empty">No race dates on this board yet.</p> : null}
              {dates.map((item) => (
                <Option key={item.value} selected={date === item.value} onSelect={() => { onDate(item.value); setMenu(""); }}>{item.label}</Option>
              ))}
            </DropList>
            <Choices label="Race Type" value={race} options={raceOptions} onChange={(id) => onRace(id as RaceKind)} />
            <div className="cg-field">
              <span className="cg-micro">Claim Price</span>
              <div className="cg-range">
                <label className="cg-field">
                  <span className="cg-micro">Min $</span>
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="5,000"
                    aria-label="Minimum claim price"
                    value={moneyText(minClaim)}
                    onChange={(event) => onMinClaim(moneyDigits(event.target.value))}
                  />
                </label>
                <label className="cg-field">
                  <span className="cg-micro">Max $</span>
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="50,000"
                    aria-label="Maximum claim price"
                    value={moneyText(maxClaim)}
                    onChange={(event) => onMaxClaim(moneyDigits(event.target.value))}
                  />
                </label>
              </div>
            </div>
          </SheetSection>

          <SheetSection title="Pedigree & Signals" open={sections.pedigree} onToggle={() => setSections((current) => ({ ...current, pedigree: !current.pedigree }))}>
            <div className="cg-field">
              <span className="cg-micro">Sire</span>
              <button
                type="button"
                className="cg-drop-btn"
                aria-haspopup="listbox"
                aria-expanded={menu === "sire"}
                aria-label={`Sire, ${sire || "Any sire"}`}
                onClick={() => {
                  setSireQuery("");
                  setMenu((current) => (current === "sire" ? "" : "sire"));
                }}
              >
                <span>{sire || "Any sire"}</span>
                <i className="cg-chevron" aria-hidden="true" />
              </button>
              {menu === "sire" ? (
                <>
                  <input
                    value={sireQuery}
                    onChange={(event) => setSireQuery(event.target.value)}
                    placeholder="Find a sire"
                    aria-label="Find a sire"
                    autoComplete="off"
                  />
                  <div className="cg-drop-menu" role="listbox" aria-label="Sire">
                    <Option selected={sire === ""} onSelect={() => { onSire(""); setMenu(""); }}>Any sire</Option>
                    {shownSires.length === 0 ? (
                      <p className="cg-drop-empty">{sires.length ? "No sires match that name yet." : "No sires on this board yet."}</p>
                    ) : shownSires.map((name) => (
                      <Option key={name} selected={sire === name} onSelect={() => { onSire(name); setMenu(""); }}>{name}</Option>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            <MultiChoices label="Sex" anyLabel="Any sex" selected={sexes} options={RACE_SEXES} onChange={onSexes} />
            <MultiChoices label="Signals & Black Type" anyLabel="Any" selected={signals} options={RACE_SIGNALS} onChange={onSignals} />
          </SheetSection>
        </div>
        <footer className="cg-filter-foot">
          <button type="button" className="cg-filter-clear" onClick={onClear}>Clear all</button>
          <button type="button" className="cg-go" aria-busy={counting || undefined} onClick={onApply}>{showLabel}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
