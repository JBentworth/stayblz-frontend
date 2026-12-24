import { Fragment, useEffect, useId, useRef, useState } from "react";

/** A glass list in place of a native select. */
export default function GlassSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  id,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; group?: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const currentOption = options.find((option) => option.value === value);
  const current = currentOption
    ? currentOption.group
      ? `${currentOption.group} · ${currentOption.label}`
      : currentOption.label
    : "Choose";

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className={`st-field st-glass-select${open ? " is-open" : ""}`} ref={root}>
      {label ? <span id={id ? `${id}-label` : undefined}>{label}</span> : null}
      <button
        type="button"
        id={id}
        className="st-glass-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => setOpen((next) => !next)}
      >
        {current}
      </button>
      {open && (
        <ul id={listId} className="st-glass-menu gx-glass" role="listbox" aria-label={label}>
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
      )}
    </div>
  );
}
