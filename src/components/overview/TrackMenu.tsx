import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type Track = { slug: string; name?: string | null; country?: string | null };

/** Frosted track filter. Replaces the native select on the overview toolbar. */
export default function TrackMenu({
  value,
  tracks,
  onChange,
}: {
  value: string;
  tracks: Track[];
  onChange: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const options = [
    { slug: "", label: "All tracks" },
    ...(value && !tracks.some((track) => track.slug === value) ? [{ slug: value, label: value }] : []),
    ...tracks.map((track) => ({
      slug: track.slug,
      label: `${track.name || track.slug}${track.country ? ` (${track.country.toUpperCase()})` : ""}`,
    })),
  ];
  const current = options.find((option) => option.slug === value)?.label ?? "All tracks";

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChange(option.slug);
    setOpen(false);
  }

  function onKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => {
        const next = event.key === "ArrowDown" ? index + 1 : index - 1;
        return (next + options.length) % options.length;
      });
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      if (!open) {
        setOpen(true);
        return;
      }
      event.preventDefault();
      choose(active);
    }
  }

  return (
    <div className={`gd-select gd-track${open ? " is-open" : ""}`} ref={root}>
      <span>Track</span>
      <button
        type="button"
        className="gd-track-btn"
        role="combobox"
        aria-label="Filter overview by track"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => setOpen((next) => !next)}
        onKeyDown={onKey}
      >
        {current}
      </button>
      {open && (
        <ul id={listId} className="gd-track-menu gx-glass" role="listbox" aria-label="Tracks">
          {options.map((option, index) => (
            <li key={option.slug || "all"}>
              <button
                type="button"
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.slug === value}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
