import { useId, useState } from "react";

const WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parse(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function stamp(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function label(value: string) {
  const parts = parse(value);
  if (!parts) return "Choose a date";
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** A month grid in place of a native date input. */
export default function CareDate({
  label: field,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const start = parse(value) ?? { y: 2026, m: 12, d: 1 };
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState({ y: start.y, m: start.m });
  const panelId = useId();
  const first = new Date(Date.UTC(cursor.y, cursor.m - 1, 1));
  const blanks = first.getUTCDay();
  const days = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const title = first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  function shift(by: number) {
    const next = new Date(Date.UTC(cursor.y, cursor.m - 1 + by, 1));
    setCursor({ y: next.getUTCFullYear(), m: next.getUTCMonth() + 1 });
  }

  return (
    <div className="care-date">
      <span id={`${panelId}-label`}>{field}</span>
      <button
        type="button"
        className="care-date-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${panelId}-label`}
        onClick={() => setOpen((cur) => !cur)}
      >
        {value ? label(value) : "Choose a date"}
      </button>
      {open && (
        <div className="care-date-panel" role="dialog" aria-label={field}>
          <div className="care-date-nav">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
            <strong>{title}</strong>
            <button type="button" aria-label="Next month" onClick={() => shift(1)}>›</button>
          </div>
          <div className="care-date-week" aria-hidden="true">
            {WEEK.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="care-date-grid" role="grid">
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const day = i + 1;
              const iso = stamp(cursor.y, cursor.m, day);
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  aria-pressed={value === iso}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
          {value && (
            <button type="button" className="cm-btn" onClick={() => { onChange(""); setOpen(false); }}>
              Clear date
            </button>
          )}
        </div>
      )}
    </div>
  );
}
