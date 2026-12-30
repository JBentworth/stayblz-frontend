import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Box = { top: number; left: number; width: number; maxHeight: number };

function shellTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function viewportFloor() {
  const tabbar = document.querySelector(".gx-tabbar");
  if (tabbar instanceof HTMLElement) {
    const rect = tabbar.getBoundingClientRect();
    if (rect.height > 0 && getComputedStyle(tabbar).display !== "none") return rect.top;
  }
  return window.innerHeight;
}

/** A glass list in place of a native select. */
export default function GlassSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  id,
  portal = false,
  menuClassName,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; group?: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  /** Draw the list on document.body so glass cards cannot cover or clip it. */
  portal?: boolean;
  menuClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const listId = useId();
  const currentOption = options.find((option) => option.value === value);
  const current = currentOption
    ? currentOption.group
      ? `${currentOption.group} · ${currentOption.label}`
      : currentOption.label
    : "Choose";

  function place() {
    const el = button.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
    const floor = viewportFloor();
    const below = floor - rect.bottom - 8;
    const above = rect.top - 8;
    const upward = below < 88 && above > below;
    const maxCap = Math.min(360, Math.max(88, window.innerHeight * 0.7));
    const maxHeight = upward ? Math.min(maxCap, Math.max(88, above)) : maxCap;
    const top = upward ? Math.max(8, rect.top - 4 - maxHeight) : rect.bottom + 4;
    setBox({ top, left, width, maxHeight });
  }

  useLayoutEffect(() => {
    if (!portal || !open) {
      setBox(null);
      return;
    }
    place();
  }, [portal, open, options.length]);

  useLayoutEffect(() => {
    if (!portal || !open || !box || !menu.current || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    if (box.top >= rect.bottom) return;
    const height = menu.current.getBoundingClientRect().height;
    const top = Math.max(8, rect.top - 4 - height);
    if (Math.abs(top - box.top) > 0.5) setBox({ ...box, top });
  }, [portal, open, box]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (root.current?.contains(target) || menu.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    if (portal) {
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
    }
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, portal]);

  const list = open && (!portal || box) ? (
    <ul
      ref={menu}
      id={listId}
      className={`st-glass-menu${portal ? " gx-layer is-portal" : " gx-glass"}${menuClassName ? ` ${menuClassName}` : ""}`}
      role="listbox"
      aria-label={label}
      data-theme={portal ? shellTheme() : undefined}
      style={portal && box ? { top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight } : undefined}
    >
      {options.map((option, index) => {
        const showGroup = Boolean(option.group) && option.group !== options[index - 1]?.group;
        return (
          <Fragment key={option.value || `empty-${index}`}>
            {showGroup ? (
              <li className="st-glass-group" role="presentation">
                {option.group}
              </li>
            ) : null}
            <li>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                aria-label={option.group ? `${option.group} ${option.label}` : option.label}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          </Fragment>
        );
      })}
    </ul>
  ) : null;

  return (
    <div className={`st-field st-glass-select${open ? " is-open" : ""}`} ref={root}>
      {label ? <span id={id ? `${id}-label` : undefined}>{label}</span> : null}
      <button
        ref={button}
        type="button"
        id={id}
        className="st-glass-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label || undefined}
        disabled={disabled}
        onClick={() => setOpen((next) => !next)}
      >
        {current}
      </button>
      {portal ? (list ? createPortal(list, document.body) : null) : list}
    </div>
  );
}
