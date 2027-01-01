import { useEffect, useRef, useState } from "react";
import { HorseViewer } from "../community/HorseShare";
import {
  SEX_LABELS,
  ageYearsLabel,
  racingSexLabel,
  STATUS_LABELS,
  community,
  horseImageUrl,
  money,
  type HorseSex,
  type HorseStatus,
  type PublicHorse,
  type PublicHorseFilters,
} from "../community/api";
import { racingAgeYears } from "../../share/racingAge";
import AddToVirtualButton from "./AddToVirtualButton";
import OneTapFollowButton from "./OneTapFollowButton";
import { initials } from "./AddVirtualHorseDialog";
import { HorseCover, preloadHorseCovers } from "../community/horseCover";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

const EMPTY: Required<Omit<PublicHorseFilters, "raced">> & { raced: boolean } = {
  q: "",
  breed: "",
  sex: "",
  status: "",
  foaledFrom: "",
  foaledTo: "",
  raced: false,
};
type Filters = typeof EMPTY;
const SEXES = Object.keys(SEX_LABELS).filter(Boolean) as HorseSex[];
const STATUSES = Object.keys(STATUS_LABELS) as HorseStatus[];
const validYear = (v: string) => v === "" || (/^\d{4}$/.test(v) && Number(v) >= 1980 && Number(v) <= 2100);

/**
 * Members' horses every Stayblz member can see, as a list: searched by name (`q`, from Public horses' search box) and,
 * with `filters`, by breed, sex, status, foaling year and "has raced". Each row opens the horse viewer and can be
 * tracked in Virtual Stayblz.
 */
export default function PublicHorsesPanel({
  q,
  filters: withFilters,
  oneTapFollow = false,
}: {
  q: string;
  filters: boolean;
  oneTapFollow?: boolean;
}) {
  const [filters, setFilters] = useState<Filters>({ ...EMPTY, q });
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const [breeds, setBreeds] = useState<string[]>([]);
  const [horses, setHorses] = useState<PublicHorse[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [viewing, setViewing] = useState<PublicHorse | null>(null);
  const generation = useRef(0);

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  useEffect(() => set("q", q), [q]);
  // Hidden filters never narrow the list.
  useEffect(() => {
    if (!withFilters) setFilters((f) => ({ ...EMPTY, q: f.q }));
  }, [withFilters]);
  const clear = () => setFilters((f) => ({ ...EMPTY, q: f.q }));
  const yearsOk = validYear(filters.foaledFrom) && validYear(filters.foaledTo);

  // Typing waits a moment; choices apply straight away. Bad years aren't sent.
  useEffect(() => {
    if (!yearsOk) return;
    const t = setTimeout(() => setApplied({ ...filters, q: filters.q.trim() }), filters.q !== applied.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [filters, yearsOk]);

  useEffect(() => {
    const c = new AbortController();
    community
      .publicHorseBreeds(c.signal)
      .then((r) => !c.signal.aborted && setBreeds(Array.isArray(r.breeds) ? r.breeds : []))
      .catch(() => {
        /* The breed filter just shows no choices. */
      });
    return () => c.abort();
  }, []);

  useEffect(() => {
    const g = ++generation.current;
    const c = new AbortController();
    setHorses(null);
    setNext(null);
    setError("");
    community
      .publicHorses(applied, null, c.signal)
      .then((r) => {
        if (g !== generation.current) return;
        setHorses(r.horses);
        preloadHorseCovers(r.horses.map((horse) => horse.coverImageId));
        setNext(r.next);
      })
      .catch((e) => g === generation.current && !c.signal.aborted && setError(e instanceof Error ? e.message : "Public horses couldn't be loaded."));
    return () => c.abort();
  }, [applied]);

  async function loadMore() {
    if (!next || more) return;
    const g = generation.current;
    setMore(true);
    try {
      const r = await community.publicHorses(applied, next);
      if (g !== generation.current) return;
      setHorses((h) => [...(h ?? []), ...r.horses.filter((x) => !(h ?? []).some((y) => y.id === x.id))]);
      setNext(r.next);
    } catch (e) {
      if (g === generation.current) setError(e instanceof Error ? e.message : "More horses couldn't be loaded.");
    } finally {
      setMore(false);
    }
  }

  const active = (["breed", "sex", "status", "foaledFrom", "foaledTo"] as const).filter((k) => filters[k]).length + (filters.raced ? 1 : 0);
  const anything = active > 0 || !!filters.q.trim();

  return (
    <section className="vs-public" aria-label="Members' horses">
      {withFilters && <div className="vs-pfilters">
        <div className="vs-psearch vs-pfilter-bar">
          <button
            type="button"
            className="vs-btn vs-pfilter-toggle"
            aria-expanded={showFilters}
            aria-controls="vs-pfilter-panel"
            onClick={() => setShowFilters((v) => !v)}
          >
            Filters{active > 0 && <span className="vs-count">{active}</span>}
          </button>
        </div>
        <div className="vs-pfilter-grid" id="vs-pfilter-panel" data-open={showFilters || undefined}>
          <label className="vs-field">
            <span>Breed</span>
            <select value={filters.breed} onChange={(e) => set("breed", e.target.value)}>
              <option value="">Any breed</option>
              {breeds.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="vs-field">
            <span>Sex</span>
            <select value={filters.sex} onChange={(e) => set("sex", e.target.value)}>
              <option value="">Any</option>
              {SEXES.map((s) => (
                <option key={s} value={s}>{SEX_LABELS[s]}</option>
              ))}
            </select>
          </label>
          <label className="vs-field">
            <span>Status</span>
            <select value={filters.status} onChange={(e) => set("status", e.target.value)}>
              <option value="">Any</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </label>
          <label className="vs-field">
            <span>Foaled from</span>
            <input inputMode="numeric" value={filters.foaledFrom} onChange={(e) => set("foaledFrom", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2018" aria-invalid={!validYear(filters.foaledFrom) || undefined} />
          </label>
          <label className="vs-field">
            <span>Foaled to</span>
            <input inputMode="numeric" value={filters.foaledTo} onChange={(e) => set("foaledTo", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2024" aria-invalid={!validYear(filters.foaledTo) || undefined} />
          </label>
          <label className="vs-check">
            <input type="checkbox" checked={filters.raced} onChange={(e) => set("raced", e.target.checked)} />
            <span>Has raced</span>
          </label>
          {active > 0 && (
            <button type="button" className="vs-link vs-pclear" onClick={clear}>
              Clear all
            </button>
          )}
        </div>
        {!yearsOk && <p className="form-error" role="alert">Enter foaling years as 4 digits between 1980 and 2100.</p>}
      </div>}

      <p className="vs-muted" aria-live="polite">
        {horses === null
          ? "Horses from Stayblz members' inventories, visible to everyone, most followed first."
          : `${horses.length}${next ? "+" : ""} horse${horses.length === 1 && !next ? "" : "s"}${anything ? " match" : ""}. Most followed first. Open one to see its photos and record.`}
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}

      {horses === null && !error ? (
        <p className="vs-muted" aria-busy="true">Loading public horses…</p>
      ) : horses && horses.length === 0 ? (
        <div className="vs-empty">
          <h3>{active > 0 ? "No public horses match these filters" : anything ? `No members' horses match “${filters.q.trim()}”` : "No public horses yet"}</h3>
          {active > 0 && (
            <button type="button" className="vs-btn" onClick={clear}>Clear filters</button>
          )}
        </div>
      ) : horses ? (
        <div className="vs-plist" role="table" aria-label="Public horses">
          <div className="vs-prow vs-phead" role="row">
            <span role="columnheader">Horse</span>
            <span role="columnheader">Breed</span>
            <span role="columnheader">Sex · Age</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Record</span>
            <span role="columnheader">Earnings</span>
            <span role="columnheader">Owner</span>
            <span role="columnheader"><span className="vs-sr">Track</span></span>
          </div>
          {horses.map((h, index) => {
            const age = h.foaledYear ? racingAgeYears(h.foaledYear) : null;
            return (
              <div className="vs-prow" role="row" key={h.id} data-horse={h.name}>
                <span role="cell" className="vs-pcell-horse">
                  <button type="button" className="vs-pname" onClick={() => setViewing(h)} aria-label={`Open ${h.name}`}>
                    <span className="vs-thumb" aria-hidden="true">
                      {h.coverImageId ? <HorseCover src={horseImageUrl(h.coverImageId)} eager={index < 6} /> : initials(h.name)}
                    </span>
                    <span className="vs-result-text">
                      <strong>{h.name}</strong>
                      <HorsePedigreeLine horse={h} />
                      {h.followers !== undefined && <small className="vs-followers">{h.followers} following</small>}
                    </span>
                  </button>
                </span>
                <span role="cell" data-label="Breed">{h.breed || "—"}</span>
                <span role="cell" data-label="Sex · Age">
                  {[h.sex ? racingSexLabel(h.sex, age) : "", ageYearsLabel(age)].filter(Boolean).join(" · ") || "—"}
                </span>
                <span role="cell" data-label="Status">
                  <span className={`vs-status is-${h.status}`}>{STATUS_LABELS[h.status] ?? h.status}</span>
                </span>
                <span role="cell" data-label="Record" className="vs-mono">
                  {h.stats.starts ? `${h.stats.wins}-${h.stats.places}-${h.stats.shows} · ${h.stats.starts} start${h.stats.starts === 1 ? "" : "s"}` : "Unraced"}
                </span>
                <span role="cell" data-label="Earnings" className="vs-mono">
                  {h.stats.earningsCents != null ? money(h.stats.earningsCents, true) : "Hidden"}
                </span>
                <span role="cell" data-label="Owner">{h.owner.name}</span>
                <span role="cell" className={`vs-pcell-track${oneTapFollow ? " is-follow" : ""}`}>
                  {oneTapFollow && <OneTapFollowButton target={{ communityHorseId: h.id }} name={h.name} />}
                  <AddToVirtualButton target={{ communityHorseId: h.id }} name={h.name} compact />
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {next && (
        <div className="vs-more">
          <button type="button" className="vs-btn" disabled={more} onClick={() => void loadMore()}>
            {more ? "Loading…" : "Show more horses"}
          </button>
        </div>
      )}
      {viewing && (
        <HorseViewer
          horseId={viewing.id}
          name={viewing.name}
          initial={viewing.coverImageId ? [{ id: viewing.coverImageId, kind: "photo", width: null, height: null, hasPoster: false }] : []}
          startId={viewing.coverImageId ?? ""}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}
