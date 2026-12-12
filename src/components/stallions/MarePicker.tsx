import { useMemo, useState } from "react";
import { breedLabel } from "./options";
import type { SavedMare } from "./types";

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

function initials(name: string) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

function ageOf(foaled: number | null) {
  if (!foaled) return "";
  const years = new Date().getFullYear() - foaled;
  return years >= 0 ? `${years} yrs` : "";
}

/** Searchable list of the owner's mares, with type-in last. */
export default function MarePicker({
  mares,
  selected,
  onSelect,
  onType,
}: {
  mares: PickerMare[];
  selected: string;
  onSelect: (mare: PickerMare) => void;
  onType: () => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const needle = query.trim().toLowerCase();
  const shown = useMemo(
    () => mares.filter((mare) => !needle || `${mare.name} ${mare.sire} ${mare.dam} ${mare.breed}`.toLowerCase().includes(needle)),
    [mares, needle],
  );
  const current = mares.find((mare) => mare.id === selected);

  return (
    <div className={`st-mare-picker${open ? " is-open" : ""}`}>
      <div className="st-mare-picker-head">
        <span className="st-kicker">Mare</span>
        <span className="st-mare-count">{mares.length} {mares.length === 1 ? "mare" : "mares"}</span>
      </div>
      <button type="button" className="st-glass-select-btn" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((next) => !next)}>
        {current ? current.name : selected === "typed" ? "Type in another mare" : "Choose a mare"}
      </button>
      {open && (
        <div className="st-mare-panel gx-glass" role="listbox" aria-label="Your mares">
          <input
            className="st-mare-search"
            value={query}
            placeholder="Search by name, sire, or dam"
            aria-label="Search mares"
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul>
            {shown.map((mare) => {
              const parents = [mare.sire, mare.dam].filter(Boolean).join(" x ");
              const photo = mare.photo;
              return (
                <li key={mare.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected === mare.id}
                    className={selected === mare.id ? "is-on" : ""}
                    onClick={() => {
                      onSelect(mare);
                      setOpen(false);
                    }}
                  >
                    {photo ? <img src={photo} alt="" /> : <span className="st-mare-initials" aria-hidden="true">{initials(mare.name)}</span>}
                    <span className="st-mare-copy">
                      <strong>{mare.name}</strong>
                      <small>
                        <em>{breedLabel(mare.breed) || mare.breed || "Breed not set"}</em>
                        {ageOf(mare.foaled) ? ` · ${ageOf(mare.foaled)}` : ""}
                        {parents ? ` · ${parents}` : ""}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
            {!shown.length && <li className="st-muted">No mares match that search.</li>}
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
      )}
    </div>
  );
}
