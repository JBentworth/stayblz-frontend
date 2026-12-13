import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Brand from "../Brand";
import {
  alertsOn,
  countdown,
  dateRange,
  featuredFor,
  loadHub,
  salesFor,
  toggleAlert,
  type FeaturedHorse,
  type HubSale,
} from "./hubData";
import type { CatalogBreed } from "./types";
import "./hub.css";

const TABS: { id: CatalogBreed; label: string }[] = [
  { id: "quarter_horse", label: "Quarter Horse" },
  { id: "thoroughbred", label: "Thoroughbred" },
];

function dayParts(iso: string): { month: string; day: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return { month: "", day: "" };
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3], 12));
  return {
    month: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    day: String(date.getUTCDate()),
  };
}

export default function AuctionsHub() {
  const [params, setParams] = useSearchParams();
  const breed: CatalogBreed = params.get("breed") === "thoroughbred" ? "thoroughbred" : "quarter_horse";
  const [alerts, setAlerts] = useState<string[]>(() => alertsOn());
  const [live, setLive] = useState<HubSale | null>(salesFor(breed).live);
  const [upcoming, setUpcoming] = useState<HubSale[]>(salesFor(breed).upcoming);
  const [featured, setFeatured] = useState<FeaturedHorse[]>(featuredFor(breed));
  const [example, setExample] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const seed = salesFor(breed);
    setLive(seed.live);
    setUpcoming(seed.upcoming);
    setFeatured(featuredFor(breed));
    loadHub(breed, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setLive(result.live);
        setUpcoming(result.upcoming);
        setFeatured(result.featured);
        setExample(result.example);
        setError("");
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Auctions could not be loaded.");
      });
    return () => controller.abort();
  }, [breed]);

  function choose(next: CatalogBreed) {
    try {
      sessionStorage.setItem("stayblz.auction.breed", next);
    } catch {
      /* The tab still changes. */
    }
    const copy = new URLSearchParams(params);
    copy.set("breed", next);
    setParams(copy, { replace: true });
  }

  function alertFor(id: string) {
    setAlerts(toggleAlert(id));
  }

  return (
    <div className="hub">
      <div className="hub-tabs" role="tablist" aria-label="Breed">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-breed={tab.id}
            aria-selected={breed === tab.id}
            onClick={() => choose(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {example && (
        <p className="hub-example" role="note">
          Example auctions. These sales, horses, and countdowns are sample data, not a real auction.
        </p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      {live ? (
        <section className="hub-hero" aria-labelledby="hub-live-title">
          <p className="hub-kicker">
            <span className="hub-live-dot" aria-hidden="true" />
            Happening now / Bidding open
          </p>
          <h1 id="hub-live-title">{live.name}</h1>
          <p className="hub-meta">
            {live.house} · {dateRange(live)} · {live.location}
          </p>
          <p className="hub-count">
            <span className="hub-chip is-format">{live.format}</span> {live.hips} hips · {countdown(live.start, live.end)}
          </p>
          <div className="hub-hero-actions">
            <AlertButton on={alerts.includes(live.id)} onToggle={() => alertFor(live.id)} name={live.name} />
            <Link className="btn btn-quiet" to={`/auctions/${encodeURIComponent(live.id)}`}>Open sale</Link>
          </div>
        </section>
      ) : (
        <section className="hub-hero">
          <p className="hub-kicker">Happening now / Bidding open</p>
          <h1>No sale is open for bidding</h1>
          <p className="hub-meta">Upcoming sales for this breed are listed below.</p>
        </section>
      )}

      <section className="hub-block" aria-labelledby="hub-upcoming">
        <h2 id="hub-upcoming">Upcoming sales</h2>
        {upcoming.length === 0 && <p className="hub-meta">No upcoming sales for this breed.</p>}
        <ul className="hub-list">
          {upcoming.map((sale) => {
            const when = dayParts(sale.start);
            return (
              <li key={sale.id} className="hub-row">
                <div className="hub-date" aria-hidden="true">
                  <span>{when.month}</span>
                  <strong>{when.day}</strong>
                </div>
                <div className="hub-row-body">
                  <Link className="hub-sale-name" to={`/auctions/${encodeURIComponent(sale.id)}`}>{sale.name}</Link>
                  <p className="hub-meta">
                    {sale.house} · {dateRange(sale)} · {sale.location}
                  </p>
                  <p className="hub-count">
                    <span className="hub-chip is-format">{sale.format}</span> {sale.hips} hips · {countdown(sale.start, sale.end)}
                  </p>
                  <AlertButton on={alerts.includes(sale.id)} onToggle={() => alertFor(sale.id)} name={sale.name} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="hub-block" aria-labelledby="hub-featured">
        <h2 id="hub-featured">Featured horses</h2>
        <div className="hub-shelf">
          {featured.map((horse) => (
            <Link key={horse.id} className="hub-card" to={`/auctions/${encodeURIComponent(horse.saleId)}`} data-featured={horse.id}>
              <div className="hub-photo">
                {horse.photo ? (
                  <img src={horse.photo} alt="" />
                ) : (
                  <div className="hub-photo-empty">
                    <Brand />
                    <span>Seller photo coming</span>
                  </div>
                )}
                {horse.sponsored && <span className="hub-sponsored">Sponsored</span>}
              </div>
              <div className="hub-card-body">
                <div className="hub-seller">
                  <span>
                    <strong>{horse.seller}</strong>
                    <small>Seller</small>
                  </span>
                </div>
                <h3>Hip {horse.hip} · {horse.name}</h3>
                <p>{horse.sire} × {horse.dam}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function AlertButton({ on, onToggle, name }: { on: boolean; onToggle: () => void; name: string }) {
  return (
    <button type="button" className="hub-alert" aria-pressed={on} aria-label={`Alert me about ${name}`} onClick={onToggle}>
      <span className="hub-switch" aria-hidden="true" />
      Alert me
    </button>
  );
}
