import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { searchUpcomingEntriesPage, type EntryHit } from "../community/quickSearchSources";
import SearchFollowButton from "../community/SearchFollowButton";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { Icon } from "../community/ui";
import { dateLabel, ordinal } from "../racing/format";
import { DetailShell, useDetail } from "./detail";
import { formFav, type HorseRow, type HorseStart, type IndexCode, type ListMeta, type ListPage, type PersonRow, type RaceWhere } from "./formfavApi";
import { RaceDialog } from "./formfavDialogs";
import HorseProfileBody from "./HorseProfileBody";
import type { HorseCardFacts } from "../../share/horseCardFacts";
import { Career } from "./CareerLookup";
import { COUNTRIES, Toggles, listParam, listValue, n, pct, regionName, savedRacingNote, type StatsTarget } from "./formfavUi";
import { UpdatedStamp } from "../UpdatedStamp";
import PagedList from "./PagedList";
import AddToVirtualButton from "../virtual/AddToVirtualButton";
import { OlderHorseDialog, OlderHorses, OlderPeople } from "./OlderResults";
import type { OlderHorse } from "./formfavApi";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { formatPersonName } from "../../share/personName";

/**
 * Stayblz Data → Horses and Stats: A–Z lists, 20 per scroll, built on our server from FormFav's US/Canada race cards
 * (about the last 30 days and the next 1–2; lib/formFavIndex.ts in the backend).
 */

const PAGE_SIZE = 20;
/** FormFav has no North American greyhound racing, so the lists cover these two. */
const LIST_CODES: { value: IndexCode; key: string; label: string }[] = [
  { value: "gallops", key: "gallops", label: "Thoroughbreds" },
  { value: "harness", key: "harness", label: "Harness" },
];
export const codeLabel = (c: string) => LIST_CODES.find((x) => x.value === c)?.label ?? c;
const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");
type Set_ = (values: Record<string, string>) => void;

const PLACEHOLDER_PERSON = /^(to announced|to be announced|tba|tbd|n\/a|unknown)$/i;

export function personMergeKey(name: string) {
  return name
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\b(jr|junior|sr|senior|ii|iii|iv)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function richerPersonName(a: string, b: string) {
  if (a.includes(",") && !b.includes(",")) return a;
  if (b.includes(",") && !a.includes(",")) return b;
  return a.length >= b.length ? a : b;
}

function mergePersonRows(rows: PersonRow[]) {
  const merged = new Map<string, PersonRow>();
  for (const row of rows) {
    if (PLACEHOLDER_PERSON.test(row.name.trim())) continue;
    const key = personMergeKey(row.name) || row.name;
    const current = merged.get(key);
    if (!current) {
      merged.set(key, row);
      continue;
    }
    const rides = current.rides + row.rides;
    const wins = current.wins + row.wins;
    merged.set(key, {
      ...current,
      name: richerPersonName(current.name, row.name),
      rides,
      wins,
      places: current.places + row.places,
      winRate: rides ? wins / rides : null,
      upcoming: current.upcoming + row.upcoming,
      tracks: Math.max(current.tracks, row.tracks),
      lastRide: [current.lastRide, row.lastRide].filter(Boolean).sort().at(-1) ?? null,
    });
  }
  return [...merged.values()];
}

/** Search box text, applied after a short pause in typing. `initial`: from a link (the header search's "?q="). */
function useSearch(initial = "") {
  const [q, setQ] = useState(initial);
  const [query, setQuery] = useState(initial.trim());
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);
  return { q, setQ, query };
}

function Coverage({
  meta,
  noun,
  onRefresh,
  entriesOn = false,
  latestEntryDate = "",
}: {
  meta: ListMeta | null;
  noun: string;
  onRefresh: () => void;
  entriesOn?: boolean;
  latestEntryDate?: string;
}) {
  if (!meta) return null;
  const to = latestEntryDate && latestEntryDate > meta.coverage.to ? latestEntryDate : meta.coverage.to;
  const source = entriesOn ? `${noun} from US and Canada race cards and upcoming entries` : `${noun} from US and Canada race cards`;
  return (
    <>
      <p className="sd-ff-coverage" role="note">
        {savedRacingNote(meta) ? (
          savedRacingNote(meta)
        ) : meta.building ? (
          <>
            Still gathering the last 30 days of racing, so this list may be short.{" "}
            <button type="button" className="cm-link" onClick={onRefresh}>
              Refresh
            </button>
          </>
        ) : (
          `${source}, ${shortDay(meta.coverage.from)} – ${shortDay(to)}. A–Z.`
        )}
      </p>
      {!meta.saved && !meta.stale ? <UpdatedStamp data={meta} /> : null}
    </>
  );
}

// ── Horses ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export function HorsesView({ params, set, onStats }: { params: URLSearchParams; set: Set_; onStats: (t: StatsTarget) => void }) {
  const codes = listParam(params.get("hcodes"), LIST_CODES);
  const countries = listParam(params.get("hcountry"), COUNTRIES);
  // The header search links here with ?q= (fills the search) and ?horse=&hcode= (opens that horse). With ?older=<runner
  // id> the horse is one only FormFav knows (not raced here since Oct 26): its FormFav profile opens instead.
  const linkQ = params.get("q") ?? "";
  const linkOlder = params.get("older");
  const linkHorse = linkOlder === null ? params.get("horse") : null;
  const linkOlderHorse = linkOlder === null ? null : params.get("horse");
  const linkCode: IndexCode = params.get("hcode") === "harness" ? "harness" : "gallops";
  const { q, setQ, query } = useSearch(linkQ);
  const [meta, setMeta] = useState<ListMeta | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpenState] = useState<{ name: string; code: IndexCode; card?: HorseCardFacts } | null>(linkHorse ? { name: linkHorse, code: linkCode } : null);
  const [olderOpen, setOlderOpenState] = useState<OlderHorse | null>(null);
  // A new link while this page is open (another header search) shows that horse too.
  useEffect(() => {
    if (linkQ) setQ(linkQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkQ]);
  useEffect(() => {
    if (!linkHorse) return;
    setOlderOpenState(null);
    setOpenState({ name: linkHorse, code: linkCode });
  }, [linkHorse, linkCode]);
  /** Closing the horse also drops it from the address, so Back or a reload doesn't open it again. */
  const setOpen = (next: { name: string; code: IndexCode; card?: HorseCardFacts } | null) => {
    setOpenState(next);
    if (!next && (params.has("horse") || params.has("hcode"))) set({ horse: "", hcode: "" });
  };
  useEffect(() => {
    if (!linkOlderHorse) return;
    const runnerId = Number(linkOlder) > 0 ? Number(linkOlder) : null;
    // Opens straight away with what the link carries; FormFav's search then fills in last race date and pedigree.
    const bare: OlderHorse = {
      kind: "horse",
      key: `${linkCode}|${linkOlderHorse.trim().replace(/\s+/g, " ").toLowerCase()}`,
      name: linkOlderHorse,
      code: linkCode,
      lastDate: null,
      starts: null,
      runnerId,
      source: "formfav",
      countryConfirmed: true,
    };
    setOpenState(null);
    setOlderOpenState(bare);
    const c = new AbortController();
    formFav
      .olderHorses(linkOlderHorse, [linkCode], c.signal)
      .then((r) => {
        const rows = (Array.isArray(r.records) ? r.records : []).filter((h) => h.source === "formfav" && h.code === linkCode);
        const found =
          (runnerId && rows.find((h) => h.runnerId === runnerId)) || rows.find((h) => h.name.toLowerCase() === linkOlderHorse.toLowerCase());
        if (found && !c.signal.aborted) setOlderOpenState((cur) => (cur && cur.name === bare.name && cur.code === bare.code ? found : cur));
      })
      .catch(() => {
        // The bare profile already shows; FormFav's career stats load from the runner id on their own.
      });
    return () => c.abort();
  }, [linkOlderHorse, linkOlder, linkCode]);
  /** Like setOpen: closing drops the link from the address. */
  const setOlderOpen = (next: OlderHorse | null) => {
    setOlderOpenState(next);
    if (!next && params.has("older")) set({ horse: "", hcode: "", older: "" });
  };
  const [race, setRace] = useState<RaceWhere | null>(null);
  const entriesOn = useFeatures().searchUpcomingEntries1223;
  const [entryStatus, setEntryStatus] = useState({ hits: 0, loading: false, latestDate: "", settled: false });

  return (
    <>
      <div className="cm-toolbar gx-glass sd-ff-toolbar">
        <label className="cm-search">
          <Icon.Search />
          <input type="search" value={q} maxLength={60} placeholder="Search horses by name" aria-label="Search horses" onChange={(e) => setQ(e.target.value)} />
        </label>
        <Toggles label="Code" options={LIST_CODES} value={codes} onChange={(v) => set({ hcodes: listValue(v, LIST_CODES) })} />
        <Toggles label="Country" options={COUNTRIES} value={countries} onChange={(v) => set({ hcountry: listValue(v, COUNTRIES) })} />
      </div>
      <Coverage
        meta={meta}
        noun="Horses"
        onRefresh={() => setAttempt((a) => a + 1)}
        entriesOn={entriesOn}
        latestEntryDate={entryStatus.latestDate}
      />
      <EntryMatches query={query} onStatus={setEntryStatus} />
      <PagedList<HorseRow, ListPage<HorseRow>>
        key={`horses|${codes}|${countries}|${query}|${attempt}`}
        load={(offset, signal) => formFav.horses({ offset, limit: PAGE_SIZE, q: query, codes, countries }, signal)}
        onPage={setMeta}
        idOf={(h) => `${h.code}|${h.name}`}
        noun="horses"
        hideEmpty={entriesOn && query.trim().length >= 2 && (!entryStatus.settled || entryStatus.loading || entryStatus.hits > 0)}
        empty={meta?.building ? "Gathering horses…" : "No horses match"}
        emptyHint={
          meta?.building
            ? "The list fills in as the last 30 days are read. Try Refresh in a minute."
            : query.length >= 3
              ? entriesOn
                ? "No upcoming entry or last 30 days start matched that name. Older horses are listed below."
                : "Not in the last 30 days of US and Canada racing. Older horses are listed below."
              : "Try another name, code or country. Type 3 letters or more to search older horses too."
        }
        render={(h) => <HorseCard horse={h} onOpen={() => setOpen({ name: h.name, code: h.code })} />}
      />
      <OlderHorses
        q={query}
        codes={codes}
        foundElsewhere={entriesOn && entryStatus.hits > 0}
        onOpen={(h) => (h.source === "history" ? setOpen({ name: h.name, code: h.code }) : setOlderOpen(h))}
      />
      {olderOpen && <OlderHorseDialog horse={olderOpen} onClose={() => setOlderOpen(null)} />}
      {open && (
        <HorseDialog
          name={open.name}
          code={open.code}
          card={open.card}
          onClose={() => setOpen(null)}
          onRace={(where) => {
            formFav.prefetchRace(where);
            setOpen(null);
            setRace(where);
          }}
          extra={<AddToVirtualButton target={{ formfav: { name: open.name, code: open.code } }} name={open.name} />}
        />
      )}
      {race && (
        <RaceDialog
          where={race}
          onClose={() => setRace(null)}
          onStats={(t) => {
            setRace(null);
            onStats(t);
          }}
          onHorse={(h) => {
            setRace(null);
            setOpen(h);
          }}
        />
      )}
    </>
  );
}

const ENTRY_PAGE = 20;

type EntryStatus = { hits: number; loading: boolean; latestDate: string; settled: boolean };

function latestRaceDate(rows: EntryHit[], fallback = "") {
  return rows.reduce((latest, hit) => (hit.raceDate > latest ? hit.raceDate : latest), fallback);
}

/** Past and upcoming entries for the horses search. Loads more as the list grows. */
function EntryMatches({ query, onStatus }: { query: string; onStatus: (status: EntryStatus) => void }) {
  const on = useFeatures().searchUpcomingEntries1223;
  const navigate = useNavigate();
  const [hits, setHits] = useState<EntryHit[]>([]);
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setHits([]);
    setOffset(0);
    setMore(false);
    setFailed(false);
  }, [query, on]);

  useEffect(() => {
    if (!on || query.trim().length < 2) {
      onStatus({ hits: 0, loading: false, latestDate: "", settled: true });
      return;
    }
    const controller = new AbortController();
    const current = offset === 0 ? [] : hitsRef.current;
    setLoading(true);
    setFailed(false);
    onStatus({ hits: current.length, loading: true, latestDate: latestRaceDate(current), settled: false });
    void searchUpcomingEntriesPage(query.trim(), controller.signal, { offset, limit: ENTRY_PAGE })
      .then((page) => {
        if (controller.signal.aborted) return;
        const base = offset === 0 ? [] : hitsRef.current;
        const seen = new Set(base.map((hit) => hit.name.toLowerCase()));
        const added = page.hits.filter((hit) => !seen.has(hit.name.toLowerCase()));
        const next = offset === 0 ? page.hits : [...base, ...added];
        setHits(next);
        setMore(page.hasMore);
        setLoading(false);
        onStatus({ hits: next.length, loading: false, latestDate: latestRaceDate(next, page.latestDate), settled: true });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setLoading(false);
        onStatus({ hits: hitsRef.current.length, loading: false, latestDate: latestRaceDate(hitsRef.current), settled: true });
      });
    return () => controller.abort();
  }, [on, query, offset, attempt, onStatus]);

  if (!on || query.trim().length < 2) return null;
  if (!loading && !failed && hits.length === 0) return null;
  return (
    <section className="sd-entry-matches" aria-label="Race entries">
      {loading && hits.length === 0 ? <StayblzBriefLoader compact compactLabel="Searching race entries…" /> : null}
      {failed && hits.length === 0 ? (
        <p className="cm-error" role="alert">
          Race entries could not be loaded.{" "}
          <button type="button" className="cm-link" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </p>
      ) : null}
      {hits.map((hit) => (
        <article key={hit.id} className="sd-card gx-glass sd-ff-row sd-entry-row">
          <button type="button" className="sd-entry-open" onClick={() => navigate(hit.to)}>
            <span className="sd-entry-kicker">
              <span className="sd-track">{hit.code === "harness" ? "Harness" : "Thoroughbred"}</span>
              <span className="sd-pill sd-entry-badge">{hit.badge}</span>
            </span>
            <strong className="sd-title">{hit.name}</strong>
            <HorsePedigreeLine horse={hit} />
            {hit.subtitle ? <span className="sd-facts">{hit.subtitle}</span> : null}
            {hit.lastLine ? <span className="sd-facts">{hit.lastLine}</span> : null}
            {hit.trainer ? <span className="sd-facts">Trainer {hit.trainer}</span> : null}
          </button>
          <SearchFollowButton hit={hit} />
        </article>
      ))}
      {more ? (
        <button type="button" className="sd-entry-more" onClick={() => setOffset((value) => value + ENTRY_PAGE)} disabled={loading}>
          {loading ? "Loading more…" : "Load more horses"}
        </button>
      ) : null}
    </section>
  );
}

function HorseCard({ horse, onOpen }: { horse: HorseRow; onOpen: () => void }) {
  const last = horse.lastStart;
  const next = horse.nextEntry;
  return (
    <button type="button" className="sd-card gx-glass sd-ff-row" onClick={onOpen}>
      <span className="sd-track">
        {horse.countries.map(regionName).join(" · ")} · {codeLabel(horse.code)}
      </span>
      <strong className="sd-title">{horse.name}</strong>
      <HorsePedigreeLine horse={horse} />
      <span className="sd-facts">
        {horse.starts > 0
          ? `Last 30 days: ${horse.starts} ${horse.starts === 1 ? "start" : "starts"} · ${horse.wins} ${horse.wins === 1 ? "win" : "wins"} · ${horse.places} top 3`
          : "No runs in the last 30 days"}
      </span>
      {last && (
        <span className="sd-facts">
          Last: {last.position ? ordinal(last.position) : "ran"} at {last.track ?? last.slug} · {shortDay(last.date)}
        </span>
      )}
      {next && (
        <span className="sd-pill sd-ff-next">
          Entered: {next.track ?? next.slug} R{next.raceNumber} · {shortDay(next.date)}
        </span>
      )}
    </button>
  );
}

export const whereOf = (s: HorseStart): RaceWhere | null =>
  s.raceNumber === null ? null : { date: s.date, code: s.code, tz: s.timezone, track: s.slug, race: s.raceNumber, country: s.country };

export type { HorseCardFacts };

/** One race-data horse: pedigree, career, race history, and the live horse page. */
export function HorseDialog({
  name,
  code,
  onClose,
  onRace,
  extra,
  card,
}: {
  name: string;
  code: IndexCode;
  onClose: () => void;
  onRace: (where: RaceWhere) => void;
  /** Actions shown under the heading (e.g. Track in Virtual Stayblz). */
  extra?: ReactNode;
  /** Facts already on the race card, used when the horse index has no row yet. */
  card?: HorseCardFacts | null;
}) {
  const trimmed = name.trim();
  const { data: horse, error } = useDetail(() => formFav.horse(trimmed, code));
  return (
    <DetailShell label={horse?.name ?? trimmed} onClose={onClose}>
      <div className="hp-modal-body">
        {!horse && !error ? <StayblzBriefLoader compact compactLabel={`Loading ${trimmed}…`} /> : null}
        <HorseProfileBody name={trimmed} code={code} horse={horse} card={card} extra={extra} onRace={onRace} />
      </div>
    </DetailShell>
  );
}

export { Career };

// ── Jockeys / trainers ───────────────────────────────────────────────────────────────────────────────────────────────

type Kind = "jockey" | "trainer";

export function PeopleView({ params, set, onStats }: { params: URLSearchParams; set: Set_; onStats: (t: StatsTarget) => void }) {
  const kind: Kind = params.get("kind") === "trainer" ? "trainer" : "jockey";
  const codes = listParam(params.get("pcodes"), LIST_CODES);
  const countries = listParam(params.get("pcountry"), COUNTRIES);
  const { q, setQ, query } = useSearch();
  const [meta, setMeta] = useState<ListMeta | null>(null);
  const [attempt, setAttempt] = useState(0);
  const noun = kind === "jockey" ? "jockeys" : "trainers";

  return (
    <>
      <div className="cm-toolbar gx-glass sd-ff-toolbar">
        <nav className="cm-seg" aria-label="Stats for">
          <button type="button" aria-pressed={kind === "jockey"} onClick={() => set({ kind: "" })}>
            Jockeys
          </button>
          <button type="button" aria-pressed={kind === "trainer"} onClick={() => set({ kind: "trainer" })}>
            Trainers
          </button>
        </nav>
        <label className="cm-search">
          <Icon.Search />
          <input type="search" value={q} maxLength={60} placeholder={`Search ${noun} by name`} aria-label={`Search ${noun}`} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Toggles label="Code" options={LIST_CODES} value={codes} onChange={(v) => set({ pcodes: listValue(v, LIST_CODES) })} />
        <Toggles label="Country" options={COUNTRIES} value={countries} onChange={(v) => set({ pcountry: listValue(v, COUNTRIES) })} />
      </div>
      <Coverage meta={meta} noun={kind === "jockey" ? "Jockeys and drivers" : "Trainers"} onRefresh={() => setAttempt((a) => a + 1)} />
      <PagedList<PersonRow, ListPage<PersonRow>>
        key={`${kind}|${codes}|${countries}|${query}|${attempt}`}
        load={async (offset, signal) => {
          const page = await formFav.people(kind, { offset, limit: PAGE_SIZE, q: query, codes, countries }, signal);
          return { ...page, records: mergePersonRows(page.records) };
        }}
        onPage={setMeta}
        idOf={(p) => personMergeKey(p.name) || p.name}
        noun={noun}
        empty={meta?.building ? `Gathering ${noun}…` : `No ${noun} match`}
        emptyHint={
          meta?.building
            ? "The list fills in as the last 30 days are read. Try Refresh in a minute."
            : query.length >= 3
              ? `Not in the last 30 days of US and Canada racing. Older ${noun} are listed below.`
              : `Try another name, code or country. Type 3 letters or more to search older ${noun} too.`
        }
        render={(p) => (
          <PersonCard person={p} onOpen={() => onStats({ kind, name: p.name, summary: p, code: codes.length === 1 ? codes[0] : undefined })} />
        )}
      />
      <OlderPeople kind={kind} q={query} onOpen={(p) => onStats({ kind, name: p.name, older: p.source === "formfav" })} />
    </>
  );
}

function PersonCard({ person, onOpen }: { person: PersonRow; onOpen: () => void }) {
  return (
    <button type="button" className="sd-card gx-glass sd-ff-row" onClick={onOpen}>
      <span className="sd-track">{person.kind}</span>
      <strong className="sd-title">{formatPersonName(person.name)}</strong>
      <span className="sd-facts">
        Last 30 days: {n(person.rides)} {person.kind === "jockey" ? (person.rides === 1 ? "ride" : "rides") : person.rides === 1 ? "runner" : "runners"} · {n(person.wins)}{" "}
        {person.wins === 1 ? "win" : "wins"} · {pct(person.winRate)} win
      </span>
      <span className="sd-facts">
        {[person.lastRide ? `Last ${shortDay(person.lastRide)}` : null, person.upcoming ? `${person.upcoming} entered next` : null, `${person.tracks} ${person.tracks === 1 ? "track" : "tracks"}`]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </button>
  );
}

