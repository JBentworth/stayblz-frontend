import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FOALING_STATES, foalingStateLabel } from "./foalingStates";

/** Searchable glass list. Not a native select. */
export default function FoalingStatePicker({
  value,
  onChange,
  highlighted,
}: {
  value: string;
  onChange: (code: string) => void;
  highlighted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FOALING_STATES;
    return FOALING_STATES.filter((state) => state.name.toLowerCase().includes(q) || state.code.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function choose(code: string) {
    onChange(code);
    setQuery("");
    setOpen(false);
  }

  const shown = open ? query : value ? foalingStateLabel(value) : "";

  return (
    <div className={`cm-field cm-span-all cm-state-picker${highlighted ? " is-target" : ""}`} ref={root}>
      <span>Foaling state</span>
      <input
        id="horse-field-foalingState"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[active] ? `${listId}-${matches[active].code}` : undefined}
        autoComplete="off"
        placeholder="Search states"
        value={shown}
        onFocus={() => {
          setQuery("");
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
            setOpen(true);
            return;
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(matches.length - 1, index + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(0, index - 1));
          } else if (event.key === "Enter" && open) {
            event.preventDefault();
            const pick = matches[active];
            if (pick) choose(pick.code);
          } else if (event.key === "Escape") {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul id={listId} className="cm-state-menu gx-glass" role="listbox" aria-label="Foaling state">
          {value && (
            <li>
              <button type="button" onClick={() => choose("")}>
                Clear foaling state
              </button>
            </li>
          )}
          {matches.length === 0 && <li className="cm-state-empty">No matching state</li>}
          {matches.map((state, index) => (
            <li key={state.code}>
              <button
                type="button"
                id={`${listId}-${state.code}`}
                role="option"
                aria-selected={state.code === value}
                className={index === active ? "is-on" : undefined}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(state.code)}
              >
                {state.name}
                <small>{state.code}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
