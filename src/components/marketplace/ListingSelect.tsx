import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Option } from "./options";

/** Glass list in place of a native select on the listing form. */
export default function ListingSelect({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Option[];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((option) => option.value === value)?.label ?? "Choose…";

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !root.current) {
      setAbove(false);
      return;
    }
    const box = root.current.getBoundingClientRect();
    const roomBelow = window.innerHeight - box.bottom;
    setAbove(roomBelow < 220 && box.top > roomBelow);
  }, [open]);

  return (
    <div className={`mk-field mk-glass-select${open ? " is-open" : ""}${above ? " is-above" : ""}`} ref={root}>
      <span id={`${id}-label`}>{label}</span>
      <button
        type="button"
        id={id}
        className="mk-glass-select-btn"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => setOpen((next) => !next)}
      >
        {current}
      </button>
      {open ? (
        <ul id={listId} className="mk-glass-menu gx-glass" role="listbox" aria-labelledby={`${id}-label`}>
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
