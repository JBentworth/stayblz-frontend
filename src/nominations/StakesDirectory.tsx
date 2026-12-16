import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { community } from "../components/community/api";
import { ApiError, nominationsApi, type RaceSummary } from "./api";
import { conditionsLine, dayLabel, paymentKindLabel } from "./format";
import { LoadState, NomEmpty, RaceLink } from "./ui";
import ReminderSheet from "./ReminderSheet";
import StakeDream, { dreamFromSummary } from "./StakeDream";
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
  next.set("view", "stakes");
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

async function allRaces(breed: BreedChoice, q: string): Promise<RaceSummary[]> {
  const collected: RaceSummary[] = [];
  let offset = 0;
  let total = Number.POSITIVE_INFINITY;
  while (offset < total && offset < 300) {
    const page = await nominationsApi.races({ breed, q: q || undefined, limit: 100, offset });
    collected.push(...page.races.filter((race) => belongs(race, breed)));
    total = page.total ?? collected.length;
    if (!page.races.length || page.races.length < 100) break;
    offset += page.races.length;
  }
  return collected;
}

/** Stakes by breed, then state, then track. One list never mixes Quarter Horse and Thoroughbred. */
export default function StakesDirectory() {
  const [params, setParams] = useSearchParams();
  const urlBreed = params.get("breed");
  const qParam = params.get("q") ?? "";
  const state = (params.get("state") ?? "").toUpperCase();
  const track = params.get("track") ?? "";
  const [breed, setBreed] = useState<BreedChoice | null>(isBreed(urlBreed) ? urlBreed : null);
  const [draft, setDraft] = useState(qParam);
  const [races, setRaces] = useState<RaceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);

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
    if (!breed) return;
    let live = true;
    setError("");
    allRaces(breed, qParam.trim())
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
  }, [breed, qParam, attempt]);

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
  const featured = useMemo(() => {
    const ranked = [...(races ?? [])].filter((race) => !state || race.state === state);
    const withPurse = ranked.filter((race) => (race.purseAddedCents ?? 0) > 0 || (race.purseEstimatedCents ?? 0) > 0);
    const source = withPurse.length ? withPurse : ranked;
    return source
      .sort((a, b) => (b.purseAddedCents ?? b.purseEstimatedCents ?? 0) - (a.purseAddedCents ?? a.purseEstimatedCents ?? 0) || (a.nextDueOn || "9999").localeCompare(b.nextDueOn || "9999"))
      .slice(0, 6);
  }, [races, state]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof tracks>();
    for (const item of tracks) {
      if (track && item.slug !== track) continue;
      const key = item.state || "";
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map.entries()].sort((a, b) => (STATE_NAMES[a[0]] || a[0] || "ZZ").localeCompare(STATE_NAMES[b[0]] || b[0] || "ZZ"));
  }, [tracks, track]);

  const filtered = Boolean(qParam.trim() || state || track);
  const emptyTitle = open ? `No ${breedName} stakes at ${open.name}` : `No ${breedName} stakes match this search`;

  return (
    <section className="nom-stakes" aria-labelledby="nom-stakes-title">
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1 id="nom-stakes-title">Stakes</h1>
        <p className="nom-lead">The races worth pointing a horse at. Quarter Horses and Thoroughbreds stay in their own lists.</p>
      </header>
      <div className="nom-chips" role="group" aria-label="Breed">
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
        <GlassSelect
          label="Track"
          value={track}
          onChange={(value) => setParams((current) => write(current, { track: value }), { replace: true })}
          options={[{ value: "", label: "All tracks" }, ...tracks.map((item) => ({ value: item.slug, label: `${item.name} · ${item.count}` }))]}
        />
      </form>
      {stateCounts.length > 0 && (
        <div className="nom-chips nom-state-chips" role="group" aria-label="State">
          <button type="button" className="nom-chip" aria-pressed={state === ""} onClick={() => setParams((current) => write(current, { state: "" }), { replace: true })}>
            All states
          </button>
          {stateCounts.map(([code, count]) => (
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
      )}
      <LoadState loading={races === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {races && !open && featured.length > 0 && (
        <div className="nom-featured-wrap">
          <h2>Featured stakes</h2>
          <div className="nom-featured">
            {featured.map((race) => (
              <Link key={race.id} className="nom-feature gx-glass" to={`/nominations/races/${race.id}`}>
                <TrackHero slug={race.trackSlug} name={race.trackName || race.name} state={race.state} raceName={race.name} credits={false} />
                <p className="nom-horse">{race.name}</p>
                <StakeDream race={dreamFromSummary(race)} compact bare />
              </Link>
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
          <ol className="nom-list">
            {shown.map((race) => (
              <li key={race.id} className="nom-card gx-glass nom-stake-card">
                <TrackHero slug={race.trackSlug} name={race.trackName || open.name} state={race.state} raceName={race.name} />
                <p className="nom-horse">
                  <RaceLink id={race.id} name={race.name} />
                </p>
                <p className="nom-meta">
                  {[race.grade, conditionsLine(race.sexes, race.ageMin, race.ageMax, ""), race.nextKind ? paymentKindLabel(race.nextKind) : race.nextLabel, dayLabel(race.nextDueOn, "")].filter(Boolean).join(" · ")}
                </p>
                <StakeDream race={dreamFromSummary(race)} compact />
              </li>
            ))}
          </ol>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAlerts(true)}>
            Alert me
          </button>
        </div>
      )}
      {!open &&
        groups.map(([code, items]) => (
          <section key={code || "unmapped"} className="nom-state-group" aria-label={STATE_NAMES[code] || "Tracks"}>
            {code ? <h2>{STATE_NAMES[code] || code}</h2> : null}
            <ul className="nom-track-grid">
              {items.map((item) => (
                <li key={item.slug}>
                  <button type="button" className="nom-track-card gx-glass" onClick={() => setParams((current) => write(current, { track: item.slug }), { replace: true })}>
                    <TrackHero slug={item.slug} name={item.name} state={STATE_NAMES[item.state] || item.state} credits={false} />
                    <span className="nom-countline">{item.count === 1 ? "1 stake" : `${item.count} stakes`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </section>
  );
}
