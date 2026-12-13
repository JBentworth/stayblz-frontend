import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { SaleHips } from "./AuctionsPages";
import ShareSheet, { stayblzPreviewTitle, usePagePreview } from "./ShareSheet";
import {
  countdown,
  dateRange,
  hipsForSale,
  saleById,
  toggleWatch,
  watchesOn,
  type HubHip,
} from "./hubData";
import "./hub.css";

export default function SaleHub() {
  const { saleId = "" } = useParams();
  if (!saleById(saleId)) return <SaleHips />;
  return <ExampleSale saleId={saleId} />;
}

function ExampleSale({ saleId }: { saleId: string }) {
  const sale = saleById(saleId) ?? null;
  const hips = hipsForSale(saleId);
  const [query, setQuery] = useState("");
  const [sire, setSire] = useState("");
  const [sex, setSex] = useState("");
  const [consignor, setConsignor] = useState("");
  const [watches, setWatches] = useState<string[]>(() => watchesOn());
  const [sharing, setSharing] = useState(false);

  const title = sale ? stayblzPreviewTitle(sale.name) : "Sale | Stayblz";
  const description = sale
    ? `${sale.format === "live" ? "Live" : "Digital"} sale on Stayblz. ${sale.hips} hips. Example listing until auction records are loaded.`
    : "This sale is not on Stayblz.";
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
  }, [saleId]);

  if (!sale) {
    return (
      <div className="hub">
        <h1>Sale not found</h1>
        <Link className="btn btn-primary" to="/auctions">Back to auctions</Link>
      </div>
    );
  }

  return (
    <div className="hub">
      <p className="hub-meta">
        <Link to={`/auctions?breed=${sale.breed}`}>All auctions</Link>
      </p>
      <header className="hub-hero hub-sale-head">
        <p className="hub-kicker">{sale.breed === "quarter_horse" ? "Quarter Horse" : "Thoroughbred"}</p>
        <h1>{sale.name}</h1>
        <p className="hub-meta">
          {sale.house} · {dateRange(sale)} · {sale.location}
        </p>
        <p className="hub-count">
          <span className="hub-chip is-format">{sale.format}</span> {sale.hips} hips · {countdown(sale.start, sale.end)}
        </p>
        <p className="hub-example" role="note">Example sale page. These hips are sample data, not a real catalog.</p>
        <div className="hub-sale-actions">
          <a className="btn btn-quiet" href={sale.sourceUrl} target="_blank" rel="noreferrer">
            View official catalog
          </a>
          <button type="button" className="btn btn-quiet" onClick={() => setSharing(true)}>
            Share this sale
          </button>
        </div>
      </header>

      <form className="hub-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="hub-hip-search">Search hips</label>
        <input id="hub-hip-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, hip, sire, or dam" autoComplete="off" />
      </form>

      <div className="hub-filters">
        <ChipRow label="Sire" values={sires} selected={sire} onSelect={setSire} />
        <ChipRow label="Sex" values={sexes} selected={sex} onSelect={setSex} />
        <ChipRow label="Consignor" values={consignors} selected={consignor} onSelect={setConsignor} />
      </div>

      {shown.length === 0 && <p className="hub-meta">No hips match that search.</p>}
      <ul className="hub-hips">
        {shown.map((hip) => (
          <HipRow
            key={hip.id}
            hip={hip}
            watched={watches.includes(hip.id)}
            onWatch={() => setWatches(toggleWatch(hip.id))}
          />
        ))}
      </ul>

      {sharing && (
        <ShareSheet title={title} description={description} path={`/auctions/${sale.id}`} onClose={() => setSharing(false)} />
      )}
    </div>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function ChipRow({ label, values, selected, onSelect }: { label: string; values: string[]; selected: string; onSelect: (value: string) => void }) {
  if (!values.length) return null;
  return (
    <div className="hub-filter-row" role="group" aria-label={label}>
      <span>{label}</span>
      {values.map((value) => (
        <button key={value} type="button" className="hub-chip" aria-pressed={selected === value} onClick={() => onSelect(selected === value ? "" : value)}>
          {value}
        </button>
      ))}
    </div>
  );
}

function HipRow({ hip, watched, onWatch }: { hip: HubHip; watched: boolean; onWatch: () => void }) {
  return (
    <li className="hub-hip">
      <div className="hub-hip-main">
        <Link className="hub-hip-name" to={`/auction/hips/${encodeURIComponent(hip.id)}`}>
          Hip {hip.hip} · {hip.name || "Unnamed"}
        </Link>
        <small>{hip.sex} · {hip.sire} × {hip.dam}</small>
        <small>Consignor {hip.consignor}</small>
        {hip.matchHref && hip.matchName && (
          <Link to={hip.matchHref}>On Stayblz: {hip.matchName}</Link>
        )}
      </div>
      <button type="button" className="hub-star" aria-pressed={watched} aria-label={watched ? `Stop watching hip ${hip.hip}` : `Watch hip ${hip.hip}`} onClick={onWatch}>
        {watched ? "★" : "☆"}
      </button>
    </li>
  );
}
