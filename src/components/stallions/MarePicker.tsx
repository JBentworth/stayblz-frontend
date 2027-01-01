import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { breedLabel } from "./options";
import { CatalogEntry } from "../auction/CatalogEntry";
import type { SavedMare } from "./types";
import { racingAgeYears } from "../../share/racingAge";

export type InventoryMare = {
  id: string;
  name: string;
  breed: string;
  foaled: number | null;
  photo: string | null;
  sire: string;
  dam: string;
  damSire: string;
  pedigree: Record<string, string> | null;
  tests: Record<string, number> | null;
  catalog?: boolean;
};

export type PickerMare = {
  id: string;
  kind: "inventory" | "saved";
  name: string;
  breed: string;
  foaled: number | null;
  photo: string | null;
  sire: string;
  dam: string;
  damSire: string;
  pedigree: Record<string, string>;
  genetics: Record<string, 0 | 1 | 2>;
  catalog?: boolean;
};

const copies = (value: number): 0 | 1 | 2 | null => (value === 0 || value === 1 || value === 2 ? value : null);

export function fromInventory(mare: InventoryMare): PickerMare {
  const pedigree = { ...(mare.pedigree ?? {}) };
  if (mare.sire && !pedigree.s) pedigree.s = mare.sire;
  if (mare.dam && !pedigree.d) pedigree.d = mare.dam;
  if (mare.damSire && !pedigree.ds) pedigree.ds = mare.damSire;
  const genetics: Record<string, 0 | 1 | 2> = {};
  for (const [key, value] of Object.entries(mare.tests ?? {})) {
    const next = copies(value);
    if (next !== null) genetics[key] = next;
  }
  return {
    id: `inventory:${mare.id}`,
    kind: "inventory",
    name: mare.name,
    breed: mare.breed,
    foaled: mare.foaled,
    photo: mare.photo,
    sire: pedigree.s ?? "",
    dam: pedigree.d ?? "",
    damSire: pedigree.ds ?? "",
    pedigree,
    genetics,
    catalog: mare.catalog,
  };
}

export function fromSaved(mare: SavedMare): PickerMare {
  return {
    id: `saved:${mare.id}`,
    kind: "saved",
    name: mare.name,
    breed: mare.breed,
    foaled: mare.foaled,
    photo: null,
    sire: mare.pedigree.s ?? "",
    dam: mare.pedigree.d ?? "",
    damSire: mare.pedigree.ds ?? "",
    pedigree: { ...mare.pedigree },
    genetics: { ...mare.genetics },
  };
}

/** Inventory wins over a saved mare with the same horse id or the same name. */
export function dedupePickerMares(mares: PickerMare[]): PickerMare[] {
  const inventory = mares.filter((mare) => mare.kind === "inventory");
  const saved = mares.filter((mare) => mare.kind === "saved");
  const ids = new Set<string>();
  const names = new Set<string>();
  const out: PickerMare[] = [];
  for (const mare of [...inventory, ...saved]) {
    const bare = mare.id.replace(/^(inventory|saved):/, "");
    const name = mare.name.trim().toLowerCase();
    if (ids.has(bare)) continue;
    if (mare.kind === "saved" && name && names.has(name)) continue;
    ids.add(bare);
    if (name) names.add(name);
    out.push(mare);
  }
  return out;
}

function sameBreed(stallionBreed: string, mareBreed: string) {
  const stallion = stallionBreed.trim().toLowerCase();
  const mare = mareBreed.trim().toLowerCase();
  if (!stallion || !mare) return false;
  if (stallion.includes("thorough") && mare.includes("thorough")) return true;
  if (stallion.includes("quarter") && mare.includes("quarter")) return true;
  return stallion.replace(/[\s-]+/g, "_") === mare.replace(/[\s-]+/g, "_");
}

function groupLabel(breed: string) {
  const text = breed.trim().toLowerCase();
  if (text.includes("thorough")) return "Thoroughbred mares";
  if (text.includes("quarter")) return "Quarter Horse mares";
  const title = breed.trim() || "Other";
  return `${title} mares`;
}

function initials(name: string) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

function breedBucket(breed: string): "qh" | "tb" | "other" {
  const text = breed.trim().toLowerCase();
  if (text.includes("thorough") || text === "tb") return "tb";
  if (text.includes("quarter") || text === "qh") return "qh";
  return "other";
}

function ageOf(foaled: number | null) {
  if (!foaled) return "";
  const years = racingAgeYears(foaled) ?? -1;
  if (years < 0) return "";
  return years === 1 ? "1 yr" : `${years} yrs`;
}

/** Searchable list of the owner's mares, with type-in last. */
export default function MarePicker({
  mares,
  selected,
  stallionBreed = "",
  onSelect,
  onType,
  openToken = 0,
}: {
  mares: PickerMare[];
  selected: string;
  stallionBreed?: string;
  onSelect: (mare: PickerMare) => void;
  onType: () => void;
  /** Bump this to open the same list from another control. */
  openToken?: number;
}) {
  const [query, setQuery] = useState("");
  const [breedFilter, setBreedFilter] = useState<"all" | "qh" | "tb">("all");
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(() => window.matchMedia("(max-width: 900px)").matches);
  const searchRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    const matched = mares
      .filter((mare) => breedFilter === "all" || breedBucket(mare.breed) === breedFilter)
      .filter((mare) => !needle || `${mare.name} ${mare.sire} ${mare.dam} ${mare.breed}`.toLowerCase().includes(needle))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
    const first = matched.filter((mare) => sameBreed(stallionBreed, mare.breed));
    const rest = matched.filter((mare) => !sameBreed(stallionBreed, mare.breed));
    const groups: { label: string; mares: PickerMare[] }[] = [];
    if (first.length) groups.push({ label: groupLabel(stallionBreed || first[0].breed), mares: first });
    const byBreed = new Map<string, PickerMare[]>();
    for (const mare of rest) {
      const label = groupLabel(mare.breed);
      byBreed.set(label, [...(byBreed.get(label) ?? []), mare]);
    }
    for (const label of [...byBreed.keys()].sort((a, b) => a.localeCompare(b))) {
      groups.push({ label, mares: byBreed.get(label) ?? [] });
    }
    return groups;
  }, [breedFilter, mares, needle, stallionBreed]);
  const current = mares.find((mare) => mare.id === selected);
  const openPicker = () => {
    setOpen(true);
    window.setTimeout(() => searchRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (openToken > 0) openPicker();
  }, [openToken]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const sync = () => setSheet(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const id = window.setTimeout(() => document.addEventListener("click", close), 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("click", close);
    };
  }, [open]);

  const list = (
        <div className="st-mare-panel gx-layer gx-glass" ref={panelRef} role="listbox" aria-label="Your mares">
          {sheet && (
            <div className="st-mare-sheet-head">
              <span className="st-mare-grab" aria-hidden="true" />
              <h2>Choose your mare</h2>
              <button type="button" className="st-mare-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
            </div>
          )}
          <div className="st-mare-scroll">
          <div className="st-mare-tools">
            <input
              ref={searchRef}
              className="st-mare-search"
              value={query}
              placeholder="Search by name, sire, or dam"
              aria-label="Search mares"
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="st-mare-breeds" role="group" aria-label="Breed">
              {(
                [
                  ["qh", "QH"],
                  ["tb", "TB"],
                  ["all", "All"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={breedFilter === id} onClick={() => setBreedFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {shown.map((group) => (
            <div key={group.label}>
              <p className="st-mare-group">{group.label}</p>
              <ul>
                {group.mares.map((mare) => {
                  const parents = [mare.sire, mare.dam].filter(Boolean).join(" x ");
                  return (
                    <li key={mare.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected === mare.id}
                        className={selected === mare.id ? "is-on" : ""}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelect(mare);
                          setOpen(false);
                        }}
                      >
                        {mare.photo ? <img src={mare.photo} alt="" loading="lazy" decoding="async" /> : <span className="st-mare-initials" aria-hidden="true">{initials(mare.name)}</span>}
                        <span className="st-mare-copy">
                          <strong>{mare.name}</strong>
                          <small>
                            <em>{breedLabel(mare.breed) || mare.breed || "Breed not set"}</em>
                            {ageOf(mare.foaled) ? ` · ${ageOf(mare.foaled)}` : ""}
                            {parents ? ` · ${parents}` : ""}
                          </small>
                        </span>
                      </button>
                      <CatalogEntry show={mare.catalog} horse={{ name: mare.name, sire: mare.sire, dam: mare.dam, year: mare.foaled }} from="/stallions/mating" />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {!shown.length && <p className="st-muted">{breedFilter === "all" ? "No mares match that search." : `No ${breedFilter === "qh" ? "Quarter Horse" : "Thoroughbred"} mares match.`}</p>}
          <ul>
            <li>
              <button
                type="button"
                role="option"
                aria-selected={selected === "typed"}
                className={selected === "typed" ? "is-on" : ""}
                onClick={() => {
                  onType();
                  setOpen(false);
                }}
              >
                <span className="st-mare-initials" aria-hidden="true">+</span>
                <span className="st-mare-copy">
                  <strong>Type in another mare</strong>
                  <small>Enter her name and pedigree yourself</small>
                </span>
              </button>
            </li>
          </ul>
          </div>
        </div>
  );

  const sheetLayer = (
    <>
      <button type="button" className="st-mare-backdrop" aria-label="Close the mare list" onClick={() => setOpen(false)} />
      {list}
    </>
  );

  return (
    <div className={`st-mare-picker${open ? " is-open" : ""}`} ref={rootRef}>
      <div className="st-mare-picker-head">
        <span className="st-kicker">Mare</span>
        <span className="st-mare-count">{mares.length} {mares.length === 1 ? "mare" : "mares"}</span>
      </div>
      {current && !open ? (
        <p className="st-mare-chip">
          <strong>{current.name}</strong>
          <button type="button" className="st-link" onClick={openPicker}>Change</button>
        </p>
      ) : (
        <button type="button" className="st-glass-select-btn" aria-expanded={open} aria-haspopup="listbox" onClick={() => (open ? setOpen(false) : openPicker())}>
          {selected === "typed" ? "Type in another mare" : "Choose a mare"}
        </button>
      )}
      {open && (sheet ? createPortal(sheetLayer, document.body) : list)}
    </div>
  );
}
