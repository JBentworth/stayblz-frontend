import { useEffect, useId, useMemo, useRef, useState } from "react";

export type SearchPickerOption = {
  id: string;
  label: string;
  hint?: string;
  group?: string;
};

/** Searchable list for a busy barn: type a few letters, then tap the match. */
export default function SearchPicker({
  label,
  value,
  options,
  placeholder,
  emptyLabel = "No matches",
  disabled = false,
  allowEmpty = false,
  emptyOption = "None",
  onChange,
}: {
  label: string;
  value: string;
  options: SearchPickerOption[];
  placeholder: string;
  emptyLabel?: string;
  disabled?: boolean;
  allowEmpty?: boolean;
  emptyOption?: string;
  onChange: (id: string) => void;
}) {
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.id === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = !q ? options : options.filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(q));
    return allowEmpty ? [{ id: "", label: emptyOption }, ...rows] : rows;
  }, [allowEmpty, emptyOption, options, query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  function choose(id: string) {
    onChange(id);
    setQuery("");
    setOpen(false);
  }

  const shown = open ? query : selected?.label ?? "";

  return (
    <div className="bl-search-picker" ref={root}>
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[active] ? `${listId}-${filtered[active].id || "empty"}` : undefined}
        value={shown}
        placeholder={selected ? selected.label : placeholder}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((n) => Math.min(filtered.length - 1, n + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((n) => Math.max(0, n - 1));
          } else if (event.key === "Enter" && open && filtered[active]) {
            event.preventDefault();
            choose(filtered[active].id);
          } else if (event.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
      />
      {open && (
        <ul className="bl-search-picker-list" role="listbox" id={listId}>
          {filtered.length === 0 ? (
            <li className="bl-search-picker-empty">{emptyLabel}</li>
          ) : (
            filtered.map((option, index) => {
              const prev = filtered[index - 1];
              const showGroup = !!option.group && option.group !== prev?.group;
              return (
                <li key={option.id || "empty"}>
                  {showGroup ? <div className="bl-search-picker-group">{option.group}</div> : null}
                  <button
                    type="button"
                    role="option"
                    id={`${listId}-${option.id || "empty"}`}
                    aria-selected={option.id === value}
                    className={index === active ? "is-active" : undefined}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(option.id)}
                  >
                    <span>{option.label}</span>
                    {option.hint ? <small>{option.hint}</small> : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
