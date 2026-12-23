import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Option } from "./options";

function enabledIndexes(options: Option[]) {
  return options.flatMap((option, index) => (option.disabled ? [] : [index]));
}

function nextEnabled(options: Option[], from: number, step: number) {
  const enabled = enabledIndexes(options);
  if (!enabled.length) return from;
  const at = enabled.indexOf(from);
  if (at < 0) return step > 0 ? enabled[0] : enabled[enabled.length - 1];
  return enabled[(at + step + enabled.length) % enabled.length];
}

/** Glass list in place of a native select on the listing form and Marketplace browse filters. */
export default function ListingSelect({
  id,
  label,
  value,
  options,
  disabled = false,
  onChange,
  placeholder = "Choose…",
  hideLabel = false,
  className,
}: {
  id: string;
  label: string;
  value: string;
  options: Option[];
  disabled?: boolean;
  onChange: (value: string) => void;
  placeholder?: string;
  hideLabel?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((option) => option.value === value)?.label ?? placeholder;
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const close = () => setOpen(false);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  const openList = (index = selectedIndex) => {
    const enabled = enabledIndexes(options);
    const start = options[index] && !options[index].disabled ? index : (enabled[0] ?? 0);
    setActive(start);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !root.current) {
      setAbove(false);
      return;
    }
    const button = root.current.querySelector(".mk-glass-select-btn");
    const box = (button ?? root.current).getBoundingClientRect();
    const roomBelow = window.innerHeight - box.bottom;
    setAbove(roomBelow < 220 && box.top > roomBelow);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const option = document.getElementById(`${listId}-opt-${active}`);
    option?.scrollIntoView({ block: "nearest" });
  }, [active, listId, open]);

  const onButtonKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openList(event.key === "ArrowDown" ? selectedIndex : selectedIndex);
        return;
      }
      setActive((index) => nextEnabled(options, index, event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key === "Home" && open) {
      event.preventDefault();
      setActive(enabledIndexes(options)[0] ?? 0);
      return;
    }
    if (event.key === "End" && open) {
      event.preventDefault();
      const enabled = enabledIndexes(options);
      setActive(enabled[enabled.length - 1] ?? 0);
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      const option = options[active];
      if (option && !option.disabled) choose(option.value);
    }
  };

  return (
    <div
      className={`mk-field mk-glass-select${open ? " is-open" : ""}${above ? " is-above" : ""}${className ? ` ${className}` : ""}`}
      ref={root}
    >
      {hideLabel ? null : <span id={`${id}-label`}>{label}</span>}
      <button
        type="button"
        id={id}
        className="mk-glass-select-btn"
        aria-label={hideLabel ? label : undefined}
        aria-labelledby={hideLabel ? undefined : `${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-opt-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onButtonKey}
      >
        {current}
      </button>
      {open ? (
        <ul
          id={listId}
          className="mk-glass-menu gx-glass"
          role="listbox"
          aria-label={hideLabel ? label : undefined}
          aria-labelledby={hideLabel ? undefined : `${id}-label`}
        >
          {options.map((option, index) => (
            <li key={option.value || option.label}>
              <button
                type="button"
                id={`${listId}-opt-${index}`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                disabled={option.disabled}
                className={index === active ? "is-active" : undefined}
                onMouseEnter={() => {
                  if (!option.disabled) setActive(index);
                }}
                onClick={() => {
                  if (!option.disabled) choose(option.value);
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
