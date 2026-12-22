/** Small SVG charts for the dashboard. Values come from stored records only. */

function shortName(name: string) {
  const clean = name.replace(/\s*\(mine\)\s*$/i, "").trim();
  return clean.length > 10 ? `${clean.slice(0, 9)}…` : clean;
}

export function FinishBars({
  finishes,
  label,
}: {
  finishes: { name: string; position: number | null }[];
  label: string;
}) {
  if (!finishes.length) return null;
  const slot = 52;
  const width = Math.max(finishes.length * slot, 160);
  return (
    <figure className="gd-chart-block">
      <figcaption>
        <strong>{label}</strong>
        <span>Finish position, last start</span>
      </figcaption>
      <svg className="gd-chart" role="img" aria-label={label} viewBox={`0 0 ${width} 108`}>
        {finishes.map((row, index) => {
          const place = row.position && row.position > 0 ? row.position : 10;
          const height = Math.max(8, Math.round(((11 - Math.min(place, 10)) / 10) * 56));
          const tone = place === 1 ? "is-win" : place <= 3 ? "is-place" : "is-out";
          return (
            <g key={`${row.name}-${index}`} transform={`translate(${index * slot + 6} 4)`}>
              <rect className={tone} x="14" y={60 - height} width="16" height={height} rx="4" />
              <text x="22" y="76" textAnchor="middle">
                {row.position ?? "–"}
              </text>
              <text x="22" y="92" textAnchor="middle">
                {shortName(row.name)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function FormSpark({ form, label }: { form: string; label: string }) {
  const points = form
    .split(/[^0-9]+/)
    .map((part) => Number(part))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 8);
  if (points.length < 2) return null;
  const width = 120;
  const height = 36;
  const step = width / (points.length - 1);
  const path = points
    .map((place, index) => {
      const x = index * step;
      const y = 4 + ((Math.min(place, 10) - 1) / 9) * (height - 8);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <figure className="gd-chart-block">
      <figcaption>
        <strong>{label}</strong>
        <span>Finish position, newest first</span>
      </figcaption>
      <svg className="gd-spark" role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`}>
        <path d={path} />
      </svg>
    </figure>
  );
}

export function RateDonut({
  wins,
  places,
  starts,
  label,
}: {
  wins: number;
  places: number;
  starts: number;
  label: string;
}) {
  const safeStarts = Math.max(starts, 0);
  const winShare = safeStarts ? wins / safeStarts : 0;
  const placeShare = safeStarts ? Math.max(0, places - wins) / safeStarts : 0;
  const restShare = Math.max(0, 1 - winShare - placeShare);
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const winLen = circ * winShare;
  const placeLen = circ * placeShare;
  const restLen = circ * restShare;
  return (
    <svg className="gd-donut" role="img" aria-label={`${label}. Win rate ${safeStarts ? Math.round(winShare * 100) : 0} percent`} viewBox="0 0 80 80">
      <circle className="gd-donut-track" cx="40" cy="40" r={radius} />
      <circle
        className="gd-donut-win"
        cx="40"
        cy="40"
        r={radius}
        strokeDasharray={`${winLen} ${circ - winLen}`}
        strokeDashoffset={circ * 0.25}
      />
      <circle
        className="gd-donut-place"
        cx="40"
        cy="40"
        r={radius}
        strokeDasharray={`${placeLen} ${circ - placeLen}`}
        strokeDashoffset={circ * 0.25 - winLen}
      />
      <circle
        className="gd-donut-rest"
        cx="40"
        cy="40"
        r={radius}
        strokeDasharray={`${restLen} ${circ - restLen}`}
        strokeDashoffset={circ * 0.25 - winLen - placeLen}
      />
      <text x="40" y="44" textAnchor="middle">
        {safeStarts ? `${Math.round(winShare * 100)}%` : "—"}
      </text>
    </svg>
  );
}

export function CountBars({
  rows,
  label,
}: {
  rows: { label: string; value: number }[];
  label: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <figure className="gd-chart-block">
      <figcaption>
        <strong>{label}</strong>
        <span>Count</span>
      </figcaption>
      <div className="gd-count-bars" role="img" aria-label={label}>
        {rows.map((row) => (
          <div key={row.label} className="gd-count-bar">
            <span>{row.label}</span>
            <b style={{ ["--gd-bar" as string]: `${Math.round((row.value / max) * 100)}%` }} />
            <strong>{row.value}</strong>
          </div>
        ))}
      </div>
    </figure>
  );
}
