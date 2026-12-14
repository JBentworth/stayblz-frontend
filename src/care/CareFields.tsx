import { useEffect, useId, useRef, useState } from "react";
import { fmtDay, zoneParts } from "../appTime";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

function parseIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function iso(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function shiftMonth(y: number, m: number, delta: number) {
  const next = new Date(Date.UTC(y, m - 1 + delta, 1));
  return { y: next.getUTCFullYear(), m: next.getUTCMonth() + 1 };
}

/** Glass date button. The real date input stays in the form, clipped out of sight, as a fallback. */
export function CareDate({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const picked = parseIso(value);
  const today = zoneParts();
  const [cursor, setCursor] = useState(() => picked ?? { y: today.year, m: today.month });
  const shown = value ? fmtDay(value) : "Choose a date";

  useEffect(() => {
    if (!open) return;
    const next = parseIso(value);
    if (next) setCursor({ y: next.y, m: next.m });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open, value]);

  const first = new Date(Date.UTC(cursor.y, cursor.m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const title = fmtDay(iso(cursor.y, cursor.m, 1), { month: "long", year: "numeric" });

  return (
    <div className="cm-field care-date" ref={root}>
      <span>{label}</span>
      <button
        type="button"
        className={`care-date-btn${value ? "" : " is-empty"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-required={required || undefined}
        aria-label={value ? `${label}, ${fmtDay(value)}` : `${label}, choose a date`}
        onClick={() => setOpen((cur) => !cur)}
      >
        {shown}
      </button>
      <input
        className="care-native"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {open && (
        <div className="care-sheet" role="dialog" aria-label={label}>
          <div className="care-sheet-head">
            <button type="button" aria-label="Previous month" onClick={() => setCursor((cur) => shiftMonth(cur.y, cur.m, -1))}>
              ‹
            </button>
            <h3>{title}</h3>
            <button type="button" aria-label="Next month" onClick={() => setCursor((cur) => shiftMonth(cur.y, cur.m, 1))}>
              ›
            </button>
          </div>
          <div className="care-days" role="group" aria-label={title}>
            {DOW.map((day, index) => (
              <span key={`${day}${index}`} className="care-dow">{day}</span>
            ))}
            {Array.from({ length: first }, (_, index) => (
              <span key={`pad${index}`} />
            ))}
            {Array.from({ length: count }, (_, index) => {
              const day = index + 1;
              const next = iso(cursor.y, cursor.m, day);
              const on = next === value;
              return (
                <button
                  key={next}
                  type="button"
                  className={`care-day${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  aria-label={fmtDay(next, { month: "long", day: "numeric", year: "numeric" })}
                  onClick={() => {
                    onChange(next);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Glass upload. The file input covers the button and stays invisible. */
export function CareFile({
  label,
  file,
  onFile,
  accept = ACCEPT,
}: {
  label: string;
  file: File | null;
  onFile: (file: File | null) => void;
  accept?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!file && input.current) input.current.value = "";
  }, [file]);

  return (
    <div className="cm-field">
      <span id={id}>{label}</span>
      <div className="care-file">
        <label className="care-file-hit">
          <input
            ref={input}
            className="care-native-file"
            type="file"
            accept={accept}
            aria-labelledby={id}
            onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          />
          <span>Upload file</span>
        </label>
        {file && (
          <span className="care-file-name">
            <span>{file.name}</span>
            <button
              type="button"
              aria-label={`Remove ${file.name}`}
              onClick={() => onFile(null)}
            >
              ×
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
