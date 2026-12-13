import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { SaleHips } from "./AuctionsPages";
import { hipCount, saleFormatLabel } from "./format";
import ShareSheet, { stayblzPreviewTitle, usePagePreview } from "./ShareSheet";
import {
  alertsOn,
  countdown,
  dateRange,
  loadSale,
  saleById,
  setHipWatch,
  setSaleAlert,
  watchesOn,
  type HubHip,
  type HubSale,
} from "./hubData";
import "./hub.css";

export default function SaleHub() {
  const { saleId = "" } = useParams();
  const [loaded, setLoaded] = useState<{ sale: HubSale | null; hips: HubHip[]; example: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(null);
    loadSale(saleId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLoaded(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ sale: saleById(saleId) ?? null, hips: [], example: !!saleById(saleId) });
      });
    return () => controller.abort();
  }, [saleId]);

  if (!loaded) return <div className="hub"><p role="status">Loading sale…</p></div>;
  if (!loaded.sale) return <SaleHips />;
  return <SaleView sale={loaded.sale} hips={loaded.hips} example={loaded.example} />;
}

function SaleView({ sale, hips, example }: { sale: HubSale; hips: HubHip[]; example: boolean }) {
  const [query, setQuery] = useState("");
  const [sire, setSire] = useState("");
  const [sex, setSex] = useState("");
  const [consignor, setConsignor] = useState("");
  const [watches, setWatches] = useState<string[]>(() => watchesOn());
  const [alerts, setAlerts] = useState<string[]>(() => alertsOn());
  const [sharing, setSharing] = useState(false);

  const title = stayblzPreviewTitle(sale.name);
  const description = example
    ? `${saleFormatLabel(sale.format)} sale on Stayblz. ${hipCount(sale.hips)}. Example listing until auction records are loaded.`
    : `${saleFormatLabel(sale.format)} sale on Stayblz. ${hipCount(sale.hips)}.`;
  usePagePreview(title, description);

  const sires = unique(hips.map((hip) => hip.sire));
  const sexes = unique(hips.map((hip) => hip.sex));
  const consignors = unique(hips.map((hip) => hip.consignor));
  const shown = useMemo(
    () =>
      hips.filter((hip) => {
        const hay = `${hip.name} ${hip.hip} ${hip.sire} ${hip.dam} ${hip.consignor}`.toLowerCase();
        if (query.trim() && !hay.includes(query.trim().toLowerCase())) return false;
        if (sire && hip.sire !== sire) return false;
        if (sex && hip.sex !== sex) return false;
        if (consignor && hip.consignor !== consignor) return false;
        return true;
      }),
    [hips, query, sire, sex, consignor],
  );

  useEffect(() => {
    setQuery("");
    setSire("");
    setSex("");
    setConsignor("");
  }, [sale.id]);

  const filtersOn = Boolean(query.trim() || sire || sex || consignor);

  return (
    <div className="hub">
      <header className="hub-hero hub-sale-head">
        <p className="hub-kicker">{sale.breed === "quarter_horse" ? "Quarter Horse" : "Thoroughbred"}</p>
        <h1>{sale.name}</h1>
        <p className="hub-meta">
          {sale.house} · {dateRange(sale)} · {sale.location}
        </p>
        <p className="hub-count">
          <span className="hub-chip is-format">{sale.format}</span> {hipCount(sale.hips)} · {countdown(sale.start, sale.end)}
        </p>
        {example && <p className="hub-example" role="note">Example sale page. These hips are sample data, not a real catalog.</p>}
        <div className="hub-sale-actions">
          {sale.sourceUrl && (
            <a className="btn btn-quiet" href={sale.sourceUrl} target="_blank" rel="noreferrer">
              View official catalog
            </a>
          )}
          <button
            type="button"
            className="hub-alert"
            aria-pressed={alerts.includes(sale.id)}
            aria-label={`Alert me about ${sale.name}`}
            onClick={() => {
              const on = !alerts.includes(sale.id);
              void setSaleAlert(sale.id, on).then(setAlerts).catch(() => undefined);
            }}
          >
            <span className="hub-switch" aria-hidden="true" />
            Alert me
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setSharing(true)}>
            Share this sale
          </button>
        </div>
      </header>

      <section className="hub-block hub-browser" aria-label="Hips">
        <form className="hub-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="hub-sr" htmlFor="hub-hip-search">Search hips</label>
          <span className="hub-search-icon" aria-hidden="true">
            <SearchIcon />
          </span>
          <input id="hub-hip-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, hip, sire, or dam" autoComplete="off" />
          {query && (
            <button type="button" className="hub-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
              ×
            </button>
          )}
        </form>

        <div className="hub-filters">
          <ChipRow label="Sire" values={sires} selected={sire} onSelect={setSire} />
          <ChipRow label="Sex" values={sexes} selected={sex} onSelect={setSex} display={sexLabel} />
          <ChipRow label="Consignor" values={consignors} selected={consignor} onSelect={setConsignor} />
          {filtersOn && (
            <button
              type="button"
              className="hub-chip hub-clear"
              onClick={() => {
                setQuery("");
                setSire("");
                setSex("");
                setConsignor("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        {shown.length === 0 && <p className="hub-meta">No hips match that search.</p>}
        <ul className="hub-hips">
          {shown.map((hip) => (
            <HipRow
              key={hip.id}
              hip={hip}
              watched={watches.includes(hip.id)}
              onWatch={() => {
                const on = !watches.includes(hip.id);
                void setHipWatch(hip.id, on).then(setWatches).catch(() => undefined);
              }}
            />
          ))}
        </ul>
      </section>

      {sharing && (
        <ShareSheet title={title} description={description} path={`/auctions/${sale.id}`} onClose={() => setSharing(false)} />
      )}
    </div>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function sexLabel(value: string): string {
  const key = value.trim().toLowerCase();
  if (key === "colt") return "Colt";
  if (key === "filly") return "Filly";
  if (key === "mare") return "Mare";
  if (key === "gelding") return "Gelding";
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function ChipRow({
  label,
  values,
  selected,
  onSelect,
  display = (value) => value,
}: {
  label: string;
  values: string[];
  selected: string;
  onSelect: (value: string) => void;
  display?: (value: string) => string;
}) {
  if (!values.length) return null;
  return (
    <div className="hub-filter-row" role="group" aria-label={label}>
      <span>{label}</span>
      {values.map((value) => {
        const on = selected === value;
        return (
          <button key={value} type="button" className="hub-chip" aria-pressed={on} onClick={() => onSelect(on ? "" : value)}>
            {on && <span className="hub-check" aria-hidden="true">✓</span>}
            {display(value)}
          </button>
        );
      })}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function HipRow({ hip, watched, onWatch }: { hip: HubHip; watched: boolean; onWatch: () => void }) {
  return (
    <li className="hub-hip">
      <div className="hub-hip-main">
        <Link className="hub-hip-name" to={`/auction/hips/${encodeURIComponent(hip.id)}`}>
          Hip {hip.hip} · {hip.name || "Unnamed"}
        </Link>
        <small>{sexLabel(hip.sex)} · {hip.sire} × {hip.dam}</small>
        <small>Consignor {hip.consignor}</small>
        {hip.matchHref && hip.matchName && (
          <Link className="hub-match" to={hip.matchHref}>
            <span className="hub-match-avatar" aria-hidden="true">{hip.matchName.slice(0, 1).toUpperCase()}</span>
            <span>On Stayblz: {hip.matchName}</span>
            <span className="hub-chevron" aria-hidden="true">›</span>
          </Link>
        )}
      </div>
      <button type="button" className="hub-star" aria-pressed={watched} aria-label={watched ? `Stop watching hip ${hip.hip}` : `Watch hip ${hip.hip}`} onClick={onWatch}>
        {watched ? "★" : "☆"}
      </button>
    </li>
  );
}
