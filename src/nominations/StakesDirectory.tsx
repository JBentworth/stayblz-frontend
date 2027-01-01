import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { community } from "../components/community/api";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type NomFilters, type RaceSummary } from "./api";
import { LoadState, NomEmpty } from "./ui";
import ReminderSheet from "./ReminderSheet";
import StakeDream, { dreamFromSummary, heroOverlay } from "./StakeDream";
import StakeWindowToggle from "./StakeWindowToggle";
import { inStakeWindow, latePayOffer, readStakeWindow, type StakeWindow } from "./stakeWindow";
import { TrackHero } from "./TrackVisual";

export type BreedChoice = "quarter_horse" | "thoroughbred";
const BREED_KEY = "stayblz.nominations.breed";
const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan",
  MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

function isBreed(value: string | null): value is BreedChoice {
  return value === "quarter_horse" || value === "thoroughbred";
}

function horseBreed(value: string): BreedChoice | null {
  const text = value.toLowerCase();
  if (text.includes("quarter") || text === "qh") return "quarter_horse";
  if (text.includes("thorough") || text === "tb") return "thoroughbred";
  return null;
}

function breedFromHorses(values: string[]): BreedChoice {
  let quarter = 0;
  let thorough = 0;
  for (const value of values) {
    const breed = horseBreed(value);
    if (breed === "quarter_horse") quarter += 1;
    if (breed === "thoroughbred") thorough += 1;
  }
  if (thorough > quarter) return "thoroughbred";
  return "quarter_horse";
}

function write(current: URLSearchParams, patch: Record<string, string>) {
  const next = new URLSearchParams(current);
  next.delete("view");
  if (!next.get("tab")) next.set("tab", "shop");
  for (const [key, value] of Object.entries(patch)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

function belongs(race: RaceSummary, breed: BreedChoice): boolean {
  if (!race.breedKnown) return true;
  return race.breed === breed;
}

const RACE_PAGE = 100;

type RaceFilter = { breed: BreedChoice; q: string; state: string; track: string; horseId?: string; status?: "all" | "upcoming" | "past" };

function mergeRaces(current: RaceSummary[], next: RaceSummary[]): RaceSummary[] {
  const seen = new Set(current.map((race) => race.id).filter(Boolean));
  const extra = next.filter((race) => race.id && !seen.has(race.id));
  return extra.length ? current.concat(extra) : current;
}

async function loadRacePage(filter: RaceFilter, offset: number): Promise<{ races: RaceSummary[]; total: number | null; rawCount: number }> {
  const page = await nominationsApi.races({
    breed: filter.breed,
    q: filter.q || undefined,
    state: filter.state || undefined,
    track: filter.track || undefined,
    horseId: filter.horseId || undefined,
    limit: RACE_PAGE,
    offset,
    status: filter.status,
  });
  return {
    races: page.races.filter((race) => belongs(race, filter.breed)),
    total: page.total,
    rawCount: page.races.length,
  };
}

async function loadFirstPage(filter: RaceFilter): Promise<{ races: RaceSummary[]; total: number | null; rawCount: number }> {
  const first = await loadRacePage(filter, 0);
  if (filter.q.trim().length < 2) return first;
  const other = filter.breed === "quarter_horse" ? "thoroughbred" : "quarter_horse";
  const extra = await loadRacePage({ ...filter, breed: other }, 0);
  return {
    races: mergeRaces(first.races, extra.races),
    total: first.total,
    rawCount: first.rawCount,
  };
}

async function loadEveryPage(filter: RaceFilter): Promise<{ races: RaceSummary[]; total: number | null; rawCount: number }> {
  let offset = 0;
  let races: RaceSummary[] = [];
  let total: number | null = null;
  let rawCount = 0;
  for (let guard = 0; guard < 40; guard += 1) {
    const page = offset === 0 ? await loadFirstPage(filter) : await loadRacePage(filter, offset);
    races = mergeRaces(races, page.races);
    total = page.total;
    rawCount += page.rawCount;
    if (page.rawCount < RACE_PAGE || (total != null && rawCount >= total) || page.rawCount === 0) break;
    offset += page.rawCount;
  }
  return { races, total, rawCount };
}

/** Stakes by breed, then state, then track. One list never mixes Quarter Horse and Thoroughbred. */
export default function StakesDirectory({ fits = {} }: { fits?: Record<string, number> }) {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const urlBreed = params.get("breed");
  const qParam = params.get("q") ?? "";
  const state = (params.get("state") ?? "").toUpperCase();
  const track = params.get("track") ?? "";
  const horse = params.get("horseId") || params.get("horse") || "";
  const onlyFits = params.get("fits") === "1" || Boolean(horse);
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const [breed, setBreed] = useState<BreedChoice | null>(() => {
    if (isBreed(urlBreed)) return urlBreed;
    try {
      const stored = localStorage.getItem(BREED_KEY);
      if (isBreed(stored)) return stored;
    } catch {
      /* Start with Quarter Horses so the shop list is not gated on horse lookup. */
    }
    return "quarter_horse";
  });
  const [draft, setDraft] = useState(qParam);
  const [races, setRaces] = useState<RaceSummary[] | null>(null);
  const [raceTotal, setRaceTotal] = useState<number | null>(null);
  const [pageSize, setPageSize] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [listedStates, setListedStates] = useState<NomFilters["states"]>([]);
  const [listedTracks, setListedTracks] = useState<NomFilters["tracks"]>([]);

  useEffect(() => {
    setDraft(qParam);
  }, [qParam]);

  useEffect(() => {
    if (isBreed(urlBreed)) {
      setBreed(urlBreed);
      localStorage.setItem(BREED_KEY, urlBreed);
      return;
    }
    if (horse) {
      let live = true;
      community
        .me()
        .then(async (mine) => {
          if (!mine.person) return "";
          const body = await community.personHorses(mine.person.id);
          const match = (body.horses ?? []).find((row) => row.id === horse);
          return match?.breed || "";
        })
        .then((value) => {
          if (!live) return;
          const next = horseBreed(value);
          if (!next) return;
          setBreed(next);
          localStorage.setItem(BREED_KEY, next);
          setParams((current) => write(current, { breed: next }), { replace: true });
        })
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }
    const stored = localStorage.getItem(BREED_KEY);
    if (isBreed(stored)) {
      setBreed(stored);
      setParams((current) => write(current, { breed: stored }), { replace: true });
      return;
    }
    let live = true;
    community
      .me()
      .then(async (mine) => {
        if (!mine.person) return [] as string[];
        const body = await community.personHorses(mine.person.id);
        return (body.horses ?? []).map((horse) => horse.breed || "");
      })
      .then((breeds) => {
        if (!live) return;
        const next = breedFromHorses(breeds);
        setBreed(next);
        localStorage.setItem(BREED_KEY, next);
        setParams((current) => write(current, { breed: next }), { replace: true });
      })
      .catch(() => {
        if (!live) return;
        setBreed("quarter_horse");
        localStorage.setItem(BREED_KEY, "quarter_horse");
      });
    return () => {
      live = false;
    };
  }, [urlBreed, horse, setParams]);

  useEffect(() => {
    if (draft.trim() === qParam.trim()) return;
    const handle = window.setTimeout(() => {
      setParams((current) => write(current, { q: draft.trim() }), { replace: true });
    }, 180);
    return () => window.clearTimeout(handle);
  }, [draft, qParam, setParams]);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    nominationsApi
      .filters(breed)
      .then((next) => {
        if (!live) return;
        setListedStates(next.states);
        setListedTracks(next.tracks);
      })
      .catch(() => {
        if (!live) return;
        setListedStates([]);
        setListedTracks([]);
      });
    return () => {
      live = false;
    };
  }, [breed]);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    setError("");
    setRaces(null);
    setRaceTotal(null);
    setPageSize(0);
    const filter: RaceFilter = { breed, q: qParam.trim(), state, track, horseId: horse || undefined, status: splitOn ? "all" : undefined };
    (splitOn ? loadEveryPage(filter) : loadFirstPage(filter))
      .then((next) => {
        if (!live) return;
        setRaces(next.races);
        setRaceTotal(next.total);
        setPageSize(next.rawCount);
      })
      .catch((reason) => {
        if (!live) return;
        setRaces([]);
        setRaceTotal(0);
        setError(reason instanceof ApiError ? reason.message : "The stakes couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [breed, qParam, state, track, horse, attempt, splitOn]);

  const hasMore = !splitOn && races !== null && pageSize >= RACE_PAGE && (raceTotal == null || pageSize < raceTotal);

  async function loadMore() {
    if (!breed || loadingMore || !races) return;
    setLoadingMore(true);
    try {
      const next = await loadRacePage({ breed, q: qParam.trim(), state, track, horseId: horse || undefined, status: splitOn ? "all" : undefined }, pageSize);
      setRaces((current) => mergeRaces(current ?? [], next.races));
      setRaceTotal(next.total);
      setPageSize((current) => current + next.rawCount);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "More stakes couldn't be loaded.");
    } finally {
      setLoadingMore(false);
    }
  }

  function chooseBreed(next: BreedChoice) {
    localStorage.setItem(BREED_KEY, next);
    setBreed(next);
    setParams((current) => write(current, { breed: next, track: "" }), { replace: true });
  }

  function clear() {
    setDraft("");
    setParams((current) => write(current, { q: "", state: "", track: "" }), { replace: true });
  }

  const breedName = breed === "thoroughbred" ? "Thoroughbred" : "Quarter Horse";
  const windowed = useMemo(() => {
    const rows = races ?? [];
    if (!splitOn) return rows;
    return rows.filter((race) => inStakeWindow(race, windowView));
  }, [races, splitOn, windowView]);

  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const race of windowed) {
      if (!race.state) continue;
      counts.set(race.state, (counts.get(race.state) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => (STATE_NAMES[a[0]] || a[0]).localeCompare(STATE_NAMES[b[0]] || b[0]));
  }, [windowed]);

  const shown = useMemo(() => {
    const rows = windowed.filter((race) => {
      if (state && race.state !== state) return false;
      if (track && race.trackSlug !== track && race.trackId !== track) return false;
      if (onlyFits && Object.keys(fits).length > 0 && race.payable !== false && !fits[race.id]) return false;
      return true;
    });
    return rows.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || (a.nextDueOn || "9999").localeCompare(b.nextDueOn || "9999") || a.name.localeCompare(b.name));
  }, [windowed, state, track, onlyFits, fits]);

  const tracks = useMemo(() => {
    const previewFor = (slug: string) => {
      const preview: string[] = [];
      for (const race of windowed) {
        if ((race.trackSlug || race.trackId) !== slug) continue;
        if (preview.length >= 3) break;
        preview.push(race.year != null && !race.name.includes(String(race.year)) ? `${race.name} ${race.year}` : race.name);
      }
      return preview;
    };
    if (!splitOn && listedTracks.length) {
      return listedTracks
        .filter((item) => !state || item.state === state)
        .map((item) => ({
          slug: item.slug || item.id,
          name: item.name || "Track",
          state: item.state,
          count: item.count,
          preview: previewFor(item.slug || item.id),
        }))
        .filter((item) => item.slug)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }
    const pool = windowed.filter((race) => !state || race.state === state);
    const map = new Map<string, { slug: string; name: string; state: string; count: number; preview: string[] }>();
    const ordered = [...pool].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || (a.nextDueOn || "9999").localeCompare(b.nextDueOn || "9999") || a.name.localeCompare(b.name));
    for (const race of ordered) {
      const slug = race.trackSlug || race.trackId;
      if (!slug) continue;
      const current = map.get(slug) ?? { slug, name: race.trackName || "Track", state: race.state, count: 0, preview: [] };
      current.count += 1;
      if (current.preview.length < 3) current.preview.push(race.year != null && !race.name.includes(String(race.year)) ? `${race.name} ${race.year}` : race.name);
      map.set(slug, current);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [listedTracks, windowed, state, splitOn]);

  const yearGroups = useMemo(() => {
    const map = new Map<string, RaceSummary[]>();
    for (const race of shown) {
      const key = race.year != null ? String(race.year) : "";
      map.set(key, [...(map.get(key) ?? []), race]);
    }
    return [...map.entries()];
  }, [shown]);

  const open = tracks.find((item) => item.slug === track) ?? null;
  const featured = useMemo(() => {
    const ranked = [...windowed].filter((race) => (!state || race.state === state) && (!onlyFits || fits[race.id]));
    const open = ranked.filter((race) => (race.payable !== false && !race.closedLabel) || (splitOn && latePayOffer(race)));
    const pool = open.length ? open : ranked;
    const withPurse = pool.filter((race) => (race.purseAddedCents ?? 0) > 0 || (race.purseEstimatedCents ?? 0) > 0);
    const source = withPurse.length ? withPurse : pool;
    return source
      .sort((a, b) => (b.purseAddedCents ?? b.purseEstimatedCents ?? 0) - (a.purseAddedCents ?? a.purseEstimatedCents ?? 0) || (a.nextDueOn || "9999").localeCompare(b.nextDueOn || "9999"))
      .slice(0, 6);
  }, [windowed, state, onlyFits, fits, splitOn]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof tracks>();
    for (const item of tracks) {
      if (track && item.slug !== track) continue;
      const key = item.state || "";
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map.entries()].sort((a, b) => (STATE_NAMES[a[0]] || a[0] || "ZZ").localeCompare(STATE_NAMES[b[0]] || b[0] || "ZZ"));
  }, [tracks, track]);

  const filtered = Boolean(qParam.trim() || state || track || onlyFits);
  const emptyTitle = open ? `No ${breedName} stakes at ${open.name}` : `No ${breedName} stakes match this search`;
  const chipStates = !splitOn && listedStates.length
    ? listedStates.map((item) => [item.state, item.count] as const)
    : stateCounts;

  return (
    <section className="nom-stakes nom-search" aria-labelledby="nom-stakes-title">
      <header className="nom-head">
        <h1 id="nom-stakes-title">Find a stake</h1>
      </header>
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) => setParams((current) => write(current, { when: next === "past" ? "past" : "" }), { replace: true })}
        />
      ) : null}
      <div className="nom-breed" role="group" aria-label="Breed">
        <button type="button" className="nom-chip" aria-pressed={breed === "quarter_horse"} onClick={() => chooseBreed("quarter_horse")}>
          Quarter Horse
        </button>
        <button type="button" className="nom-chip" aria-pressed={breed === "thoroughbred"} onClick={() => chooseBreed("thoroughbred")}>
          Thoroughbred
        </button>
      </div>
      <form
        className="nom-search-grid"
        onSubmit={(event) => {
          event.preventDefault();
          setParams((current) => write(current, { q: draft.trim() }), { replace: true });
        }}
      >
        <label className="nom-field">
          <span>Race, track, or state</span>
          <input type="search" value={draft} maxLength={80} enterKeyHint="search" autoComplete="off" placeholder="Search stakes" onChange={(event) => setDraft(event.target.value)} />
        </label>
      </form>
      <div className="nom-chips nom-state-chips" role="group" aria-label="State">
        <button
          type="button"
          className="nom-chip"
          aria-pressed={onlyFits}
          onClick={() => setParams((current) => write(current, { fits: onlyFits && !horse ? "" : "1", horse: "" }), { replace: true })}
        >
          Fits my horses
        </button>
        <button type="button" className="nom-chip" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}>
          Filters
        </button>
        <button type="button" className="nom-chip" aria-pressed={state === ""} onClick={() => setParams((current) => write(current, { state: "" }), { replace: true })}>
          All states
        </button>
        {chipStates.map(([code, count]) => (
          <button
            key={code}
            type="button"
            className="nom-chip"
            aria-pressed={state === code}
            onClick={() => setParams((current) => write(current, { state: state === code ? "" : code, track: "" }), { replace: true })}
          >
            {STATE_NAMES[code] || code} · {count}
          </button>
        ))}
      </div>
      {(filtered || splitOn) && races ? <p className="nom-countline">{shown.length === 1 ? "1 race" : `${shown.length} races`}</p> : null}
      {filtersOpen ? (
        <div className="nom-filter-sheet gx-glass" role="dialog" aria-label="Filters">
          <GlassSelect
            label="Track"
            value={track}
            onChange={(value) => setParams((current) => write(current, { track: value }), { replace: true })}
            options={[{ value: "", label: "All tracks" }, ...tracks.map((item) => ({ value: item.slug, label: `${item.name} · ${item.count}` }))]}
          />
          <button type="button" className="nom-btn nom-btn-glass" onClick={() => setFiltersOpen(false)}>
            Done
          </button>
        </div>
      ) : null}
      <LoadState loading={races === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {races && !open && featured.length > 0 && (
        <div className="nom-featured-wrap">
          <h2>Featured stakes</h2>
          <div className={`nom-featured${featured.length > 1 ? " is-many" : ""}`}>
            {featured.map((race) => (
              <article key={race.id} className="nom-feature gx-glass nom-stake-card">
                <Link to={`/nominations/races/${race.id}`}>
                    <TrackHero
                    slug={race.trackSlug}
                    name={race.trackName || "Track"}
                    state={race.state}
                    seed={race.id}
                    credits={false}
                    mark={false}
                    overlay={{ purse: heroOverlay(dreamFromSummary(race), splitOn).purse, purseLabel: heroOverlay(dreamFromSummary(race), splitOn).purseLabel, grade: race.grade, due: heroOverlay(dreamFromSummary(race), splitOn).due }}
                    priority={featured[0]?.id === race.id}
                  />
                </Link>
                {fits[race.id] ? <span className="nom-fit">Fits your horses · {fits[race.id]}</span> : null}
                <StakeDream race={dreamFromSummary(race)} compact shop onHero />
              </article>
            ))}
          </div>
        </div>
      )}
      {races && shown.length === 0 && !error ? (
        <NomEmpty
          title={emptyTitle}
          action={
            <button type="button" className="nom-btn nom-btn-glass" onClick={clear}>
              Clear filters
            </button>
          }
        >
          {filtered
            ? `Nothing published matches this ${breedName} search. Clear the filters to see every ${breedName} stake, or switch breed.`
            : splitOn && windowView === "past"
              ? `No past ${breedName} stakes match this list.`
              : splitOn
                ? `No upcoming ${breedName} stakes are open right now. Switch to Past to see races that already ran.`
                : `No ${breedName} stakes are published yet. Clear the filters or switch breed.`}
        </NomEmpty>
      ) : null}
      {open && (
        <div className="nom-track-page">
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setParams((current) => write(current, { track: "" }), { replace: true })}>
            All tracks
          </button>
          <TrackHero slug={open.slug} name={open.name} state={STATE_NAMES[open.state] || open.state} large />
          <p className="nom-countline">
            {open.count === 1 ? `1 ${breedName} stake` : `${open.count} ${breedName} stakes`}
          </p>
          {yearGroups.map(([year, items]) => (
            <section key={year || "undated"} className="nom-year-group" aria-label={year ? `${year} stakes` : "Stakes with year TBA"}>
              {yearGroups.length > 1 ? <h2>{year ? `${year} stakes` : "Year TBA"}</h2> : null}
              <ol className="nom-list">
                {items.map((race) => (
                  <li key={race.id} className="nom-card gx-glass nom-stake-card">
                    <Link to={`/nominations/races/${race.id}`}>
                      <TrackHero
                        slug={race.trackSlug}
                        name={race.trackName || open.name}
                        state={race.state}
                        seed={race.id}
                        overlay={{ purse: heroOverlay(dreamFromSummary(race), splitOn).purse, purseLabel: heroOverlay(dreamFromSummary(race), splitOn).purseLabel, grade: race.grade, due: heroOverlay(dreamFromSummary(race), splitOn).due }}
                      />
                    </Link>
                    {fits[race.id] ? <span className="nom-fit">Fits your horses · {fits[race.id]}</span> : null}
                    <StakeDream race={dreamFromSummary(race)} compact shop onHero />
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAlerts(true)}>
            Alert me
          </button>
        </div>
      )}
      {!open && horse && shown.length > 0 ? (
        <ol className="nom-list">
          {shown.map((race) => (
            <li key={race.id} className="nom-card gx-glass nom-stake-card">
              <Link to={`/nominations/races/${race.id}`}>
                <TrackHero
                  slug={race.trackSlug}
                  name={race.trackName || "Track"}
                  state={race.state}
                  seed={race.id}
                  overlay={{ purse: heroOverlay(dreamFromSummary(race), splitOn).purse, purseLabel: heroOverlay(dreamFromSummary(race), splitOn).purseLabel, grade: race.grade, due: heroOverlay(dreamFromSummary(race), splitOn).due }}
                />
              </Link>
              {fits[race.id] ? <span className="nom-fit">Fits your horses · {fits[race.id]}</span> : null}
              <StakeDream race={dreamFromSummary(race)} compact shop onHero />
            </li>
          ))}
        </ol>
      ) : null}
      {!open && !(horse && shown.length > 0) &&
        groups.map(([code, items]) => (
          <section key={code || "unmapped"} className="nom-state-group" aria-label={STATE_NAMES[code] || "Tracks"}>
            {code ? <h2>{STATE_NAMES[code] || code}</h2> : null}
            <ul className="nom-track-grid">
              {items.map((item) => (
                <li key={item.slug}>
                  <button type="button" className="nom-track-card gx-glass" onClick={() => setParams((current) => write(current, { track: item.slug }), { replace: true })}>
                    <TrackHero slug={item.slug} name={item.name} state={STATE_NAMES[item.state] || item.state} credits={false} />
                    <span className="nom-countline">{item.count === 1 ? "1 stake" : `${item.count} stakes`}</span>
                    {item.preview.length ? <span className="nom-track-preview">{item.preview.join(" · ")}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {hasMore ? (
        <p className="nom-countline">
          <button type="button" className="nom-btn nom-btn-glass" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore ? "Loading more stakes…" : "Show more stakes"}
          </button>
        </p>
      ) : null}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </section>
  );
}
