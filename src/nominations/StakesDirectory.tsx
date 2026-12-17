import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { community } from "../components/community/api";
import { ApiError, nominationsApi, type NomFilters, type RaceSummary } from "./api";
import { LoadState, NomEmpty } from "./ui";
import { shopBucket } from "./format";
import { formatMeet, type MeetView } from "./meetDates";
import { TrackWatch, useLiveChannelIds } from "./trackWatch";
import type { TrackMeetRow } from "./api";
import ReminderSheet from "./ReminderSheet";
import ShopCard from "./ShopCard";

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

function MeetRow({ group, rows, liveChannels }: { group: { slug: string; name: string }; rows: TrackMeetRow[]; liveChannels: ReadonlySet<string> }) {
  const row = meetRow(group, rows);
  const view = formatMeet(row?.meetWindow);
  const live = !!row?.tv && liveChannels.has(row.tv.channelId);
  return (
    <div className="nom-meet-row">
      <MeetPill view={view} />
      <TrackWatch tv={row?.tv ?? null} officialStreamUrl={row?.officialStreamUrl ?? null} live={live} />
    </div>
  );
}

function MeetPill({ view }: { view: MeetView }) {
  return (
    <p className={view.kind === "estimated" ? "nom-meet-pill is-estimate" : "nom-meet-pill gx-glass"}>
      <span>{view.title}</span>
      {view.note ? <small>{view.note}</small> : null}
    </p>
  );
}

function fold(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function meetRow(group: { slug: string; name: string }, rows: TrackMeetRow[]) {
  const slug = fold(group.slug);
  const name = fold(group.name);
  return rows.find((row) => {
    const id = fold(row.id);
    const label = fold(row.name);
    return id === slug || label === name || (name.length >= 6 && label.startsWith(name)) || (slug.length >= 6 && id.startsWith(slug));
  }) ?? null;
}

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

const raceCache = new Map<string, RaceSummary[]>();

async function allRaces(breed: BreedChoice, q: string, horse: string): Promise<RaceSummary[]> {
  const key = `${breed}:${q}:${horse}`;
  const cached = raceCache.get(key);
  if (cached) return cached;
  const page = await nominationsApi.races({ breed, q: q || undefined, horse: horse || undefined, limit: 100, offset: 0 });
  const races = page.races.filter((race) => belongs(race, breed));
  raceCache.set(key, races);
  return races;
}

/** Stakes by breed, then state, then track. One list never mixes Quarter Horse and Thoroughbred. */
export default function StakesDirectory({ fits = {} }: { fits?: Record<string, number> }) {
  const [params, setParams] = useSearchParams();
  const urlBreed = params.get("breed");
  const qParam = params.get("q") ?? "";
  const state = (params.get("state") ?? "").toUpperCase();
  const track = params.get("track") ?? "";
  const horse = params.get("horse") ?? "";
  const [horseCount, setHorseCount] = useState<number | null>(null);
  const onlyFits = params.get("fits") === "1" && horseCount !== 0;
  const [breed, setBreed] = useState<BreedChoice | null>(isBreed(urlBreed) ? urlBreed : null);
  const [draft, setDraft] = useState(qParam);
  const [races, setRaces] = useState<RaceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [listedStates, setListedStates] = useState<NomFilters["states"]>([]);
  const [meetRows, setMeetRows] = useState<TrackMeetRow[]>([]);
  const liveChannels = useLiveChannelIds();

  useEffect(() => {
    setDraft(qParam);
  }, [qParam]);

  useEffect(() => {
    if (isBreed(urlBreed)) {
      setBreed(urlBreed);
      localStorage.setItem(BREED_KEY, urlBreed);
      return;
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
        setParams((current) => write(current, { breed: "quarter_horse" }), { replace: true });
      });
    return () => {
      live = false;
    };
  }, [urlBreed, setParams]);

  useEffect(() => {
    if (draft.trim() === qParam.trim()) return;
    const handle = window.setTimeout(() => {
      setParams((current) => write(current, { q: draft.trim() }), { replace: true });
    }, 180);
    return () => window.clearTimeout(handle);
  }, [draft, qParam, setParams]);

  useEffect(() => {
    let live = true;
    community
      .me()
      .then(async (mine) => {
        if (!mine.person) return 0;
        const body = await community.personHorses(mine.person.id);
        return (body.horses ?? []).length;
      })
      .then((count) => {
        if (live) setHorseCount(count);
      })
      .catch(() => {
        if (live) setHorseCount(0);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    nominationsApi.trackMeets().then((rows) => {
      if (live) setMeetRows(rows);
    }).catch(() => {
      if (live) setMeetRows([]);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    nominationsApi
      .filters(breed)
      .then((next) => {
        if (live) setListedStates(next.states);
      })
      .catch(() => {
        if (live) setListedStates([]);
      });
    return () => {
      live = false;
    };
  }, [breed]);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    setError("");
    allRaces(breed, qParam.trim(), horse)
      .then((next) => {
        if (live) setRaces(next);
      })
      .catch((reason) => {
        if (!live) return;
        setRaces([]);
        setError(reason instanceof ApiError ? reason.message : "The stakes couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [breed, qParam, horse, attempt]);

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
  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const race of races ?? []) {
      if (!race.state) continue;
      counts.set(race.state, (counts.get(race.state) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => (STATE_NAMES[a[0]] || a[0]).localeCompare(STATE_NAMES[b[0]] || b[0]));
  }, [races]);

  const shown = (races ?? []).filter((race) => {
    if (state && race.state !== state) return false;
    if (track && race.trackSlug !== track && race.trackId !== track) return false;
    if (onlyFits && !fits[race.id]) return false;
    return true;
  });

  const tracks = useMemo(() => {
    const pool = (races ?? []).filter((race) => !state || race.state === state);
    const map = new Map<string, { slug: string; name: string; state: string; count: number }>();
    for (const race of pool) {
      const slug = race.trackSlug || race.trackId;
      if (!slug) continue;
      const current = map.get(slug) ?? { slug, name: race.trackName || "Track", state: race.state, count: 0 };
      current.count += 1;
      map.set(slug, current);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [races, state]);

  const open = tracks.find((item) => item.slug === track) ?? null;
  const shopGroups = useMemo(() => {
    const byTrack = new Map<string, { name: string; slug: string; races: RaceSummary[] }>();
    for (const race of shown) {
      const slug = race.trackSlug || race.trackId || race.trackName || "track";
      const current = byTrack.get(slug) ?? { name: race.trackName || "Track", slug, races: [] };
      current.races.push(race);
      byTrack.set(slug, current);
    }
    const order = ["Futurity", "Derby", "Other"] as const;
    return [...byTrack.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((group) => ({
        ...group,
        buckets: order
          .map((name) => ({ name, races: group.races.filter((race) => shopBucket(race.name) === name) }))
          .filter((bucket) => bucket.races.length > 0),
      }));
  }, [shown]);

  const filtered = Boolean(qParam.trim() || state || track || onlyFits);
  const emptyTitle = open ? `Nothing is published for ${open.name} yet` : `Nothing is published for this search`;
  const chipStates = listedStates.length
    ? listedStates.map((item) => [item.state, item.count] as const)
    : stateCounts;

  return (
    <section className="nom-stakes nom-search" aria-labelledby="nom-stakes-title">
      <header className="nom-head">
        <h1 id="nom-stakes-title">Find a stake</h1>
      </header>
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
      {breed || state || track || qParam.trim() || onlyFits ? (
        <div className="nom-filter-chips" aria-label="Active filters">
          {breed ? (
            <button type="button" aria-label={`Remove ${breedName}`} onClick={() => { localStorage.removeItem(BREED_KEY); setBreed(null); setParams((current) => write(current, { breed: "" }), { replace: true }); }}>
              {breedName} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {state ? (
            <button type="button" aria-label={`Remove ${STATE_NAMES[state] || state}`} onClick={() => setParams((current) => write(current, { state: "", track: "" }), { replace: true })}>
              {STATE_NAMES[state] || state} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {track ? (
            <button type="button" aria-label={`Remove ${open?.name || "track"}`} onClick={() => setParams((current) => write(current, { track: "" }), { replace: true })}>
              {open?.name || "Track"} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {qParam.trim() ? (
            <button type="button" onClick={() => { setDraft(""); setParams((current) => write(current, { q: "" }), { replace: true }); }}>
              {qParam.trim()} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {onlyFits ? (
            <button type="button" onClick={() => setParams((current) => write(current, { fits: "", horse: "" }), { replace: true })}>
              Fits my horses <span aria-hidden="true">×</span>
            </button>
          ) : null}
        </div>
      ) : null}
      {filtered && races ? <p className="nom-countline">{shown.length === 1 ? "1 race" : `${shown.length} races`}</p> : null}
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
            : `No ${breedName} stakes are published yet. Clear the filters or switch breed.`}
        </NomEmpty>
      ) : null}
      {shopGroups.map((group) => (
        <section key={group.slug} className="nom-shop-track" aria-label={group.name}>
          <h2>{group.name}</h2>
          <MeetRow group={group} rows={meetRows} liveChannels={liveChannels} />
          {group.buckets.map((bucket) => (
            <div key={bucket.name} className="nom-shop-bucket">
              <h3>{bucket.name}</h3>
              <ol>
                {bucket.races.map((race) => (
                  <li key={race.id}>
                    {fits[race.id] ? <p className="nom-fit">Fits your horses · {fits[race.id]}</p> : null}
                    <ShopCard race={race} horses={horseCount} selectedHorse={horse} />
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ))}
      {races && shown.length > 0 ? (
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAlerts(true)}>
          Alert me
        </button>
      ) : null}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </section>
  );
}
