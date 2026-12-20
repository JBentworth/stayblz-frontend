import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../community/ui";
import { formfavShareId } from "../../share/horseLinks";
import { dateLabel, ordinal } from "../racing/format";
import { DetailShell, DetailState, useDetail } from "./detail";
import { formFav, type HorseRow, type HorseStart, type IndexCode, type ListMeta, type ListPage, type PersonRow, type RaceWhere } from "./formfavApi";
import { RaceDialog, RunnerStatsView } from "./formfavDialogs";
import { COUNTRIES, Table, Toggles, clock, listParam, listValue, n, pct, regionName, savedRacingNote, type StatsTarget } from "./formfavUi";
import PagedList from "./PagedList";
import AddToVirtualButton from "../virtual/AddToVirtualButton";
import { OlderHorseDialog, OlderHorses, OlderPeople } from "./OlderResults";
import type { OlderHorse } from "./formfavApi";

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

function Coverage({ meta, noun, onRefresh }: { meta: ListMeta | null; noun: string; onRefresh: () => void }) {
  if (!meta) return null;
  return (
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
        `${noun} from US and Canada race cards, ${shortDay(meta.coverage.from)} – ${shortDay(meta.coverage.to)}. A–Z.`
      )}
    </p>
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
  const [open, setOpenState] = useState<{ name: string; code: IndexCode } | null>(linkHorse ? { name: linkHorse, code: linkCode } : null);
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
  const setOpen = (next: { name: string; code: IndexCode } | null) => {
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
      <Coverage meta={meta} noun="Horses" onRefresh={() => setAttempt((a) => a + 1)} />
      <PagedList<HorseRow, ListPage<HorseRow>>
        key={`horses|${codes}|${countries}|${query}|${attempt}`}
        load={(offset, signal) => formFav.horses({ offset, limit: PAGE_SIZE, q: query, codes, countries }, signal)}
        onPage={setMeta}
        idOf={(h) => `${h.code}|${h.name}`}
        noun="horses"
        empty={meta?.building ? "Gathering horses…" : "No horses match"}
        emptyHint={
          meta?.building
            ? "The list fills in as the last 30 days are read. Try Refresh in a minute."
            : query.length >= 3
              ? "Not in the last 30 days of US and Canada racing. Older horses are listed below."
              : "Try another name, code or country. Type 3 letters or more to search older horses too."
        }
        render={(h) => <HorseCard horse={h} onOpen={() => setOpen({ name: h.name, code: h.code })} />}
      />
      <OlderHorses
        q={query}
        codes={codes}
        onOpen={(h) => (h.source === "history" ? setOpen({ name: h.name, code: h.code }) : setOlderOpen(h))}
      />
      {olderOpen && <OlderHorseDialog horse={olderOpen} onClose={() => setOlderOpen(null)} />}
      {open && (
        <HorseDialog
          name={open.name}
          code={open.code}
          onClose={() => setOpen(null)}
          onRace={(where) => {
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

function HorseCard({ horse, onOpen }: { horse: HorseRow; onOpen: () => void }) {
  const last = horse.lastStart;
  const next = horse.nextEntry;
  return (
    <button type="button" className="sd-card gx-glass sd-ff-row" onClick={onOpen}>
      <span className="sd-track">
        {horse.countries.map(regionName).join(" · ")} · {codeLabel(horse.code)}
      </span>
      <strong className="sd-title">{horse.name}</strong>
      <span className="sd-facts">
        {horse.starts} {horse.starts === 1 ? "start" : "starts"} · {horse.wins} {horse.wins === 1 ? "win" : "wins"} · {horse.places} top 3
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

export type HorseCardFacts = {
  sire?: string | null;
  dam?: string | null;
  jockey?: string | null;
  trainer?: string | null;
  form?: string | null;
};

function horsePageHref(name: string, code: IndexCode, trainer?: string | null) {
  return `/h/${formfavShareId({
    code,
    name,
    breed: code === "harness" ? "Harness" : "Thoroughbred",
    trainer: trainer ?? "",
  })}`;
}

function pedigreeLine(card?: HorseCardFacts | null) {
  const sire = card?.sire?.trim() || "";
  const dam = card?.dam?.trim() || "";
  if (sire && dam) return `${sire} × ${dam}`;
  return sire || dam || "";
}

/** One race-data horse: its US/Canada starts and entries in the window, and FormFav career stats. */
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
  const { data: horse, error, retry } = useDetail(() => formFav.horse(trimmed, code));
  const pageLink = (
    <p className="sd-facts">
      <Link className="cm-link" to={horsePageHref(horse?.name ?? trimmed, horse?.code ?? code, horse?.trainer ?? card?.trainer)}>
        Open horse page
      </Link>
    </p>
  );
  const cardLine = pedigreeLine(card);
  const cardPeople = [card?.jockey && `Jockey ${card.jockey}`, card?.trainer && `Trainer ${card.trainer}`].filter(Boolean).join(" · ");
  return (
    <DetailShell label={horse?.name ?? trimmed} onClose={onClose}>
      {!horse && card && error ? (
        <>
          <header className="sd-detail-head">
            <span className="sd-track">{codeLabel(code)}</span>
            <h2>{trimmed}</h2>
            {cardLine ? <p className="sd-facts">{cardLine}</p> : null}
            {cardPeople ? <p className="sd-facts">{cardPeople}</p> : null}
            {card.form ? <p className="sd-facts">Form {card.form}</p> : null}
            {pageLink}
            {extra}
          </header>
          <h3>Career</h3>
          <Career name={trimmed} code={code} />
        </>
      ) : !horse ? (
        <DetailState error={error} retry={retry} />
      ) : (
        <>
          <header className="sd-detail-head">
            <span className="sd-track">
              {horse.countries.map(regionName).join(" · ")} · {codeLabel(horse.code)}
            </span>
            <h2>{horse.name}</h2>
            {horse.inWindow === false ? (
              <p className="sd-facts">Not raced in the US or Canada in the last 30 days{horse.lastStart ? ` · last raced ${shortDay(horse.lastStart.date)}` : ""}</p>
            ) : (
              <p className="sd-facts">
                Last 30 days in the US &amp; Canada: {horse.starts} starts · {horse.wins} wins · {horse.places} top 3
              </p>
            )}
            {horse.archive && (
              <p className="sd-facts">
                Stayblz history since {dateLabel(horse.archive.since, "short")}: {horse.archive.starts} starts · {horse.archive.wins} wins ·{" "}
                {horse.archive.places} top 3
              </p>
            )}
            {cardLine ? <p className="sd-facts">{cardLine}</p> : null}
            {(horse.jockey || horse.trainer || card?.jockey || card?.trainer) && (
              <p className="sd-facts">
                {[
                  (horse.jockey || card?.jockey) && `Jockey ${horse.jockey || card?.jockey}`,
                  (horse.trainer || card?.trainer) && `Trainer ${horse.trainer || card?.trainer}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {card?.form ? <p className="sd-facts">Form {card.form}</p> : null}
            {pageLink}
            {extra}
          </header>
          <h3>Starts and entries</h3>
          <Table
            head={["Date", "Track", "Race", "Fin", "Jockey", "Trainer"]}
            rows={horse.history.map((s, i) => {
              const where = whereOf(s);
              return {
                key: `${s.date}-${s.slug}-${s.raceNumber}-${i}`,
                scratched: s.scratched,
                cells: [
                  shortDay(s.date),
                  s.track ?? s.slug,
                  where ? (
                    <button type="button" className="cm-link" onClick={() => onRace(where)}>
                      R{s.raceNumber}
                      {clock(s.startTime) ? ` · ${clock(s.startTime)}` : ""}
                    </button>
                  ) : (
                    "—"
                  ),
                  s.scratched ? "SCR" : s.status === "final" ? (s.position ? ordinal(s.position) : "—") : s.status === "abandoned" ? "Off" : "Entered",
                  s.jockey ?? "—",
                  s.trainer ?? "—",
                ],
              };
            })}
          />
          <h3>Career</h3>
          <Career name={horse.name} code={horse.code} />
        </>
      )}
    </DetailShell>
  );
}

/** FormFav's career stats for a horse found by name (FormFav's search needs 3+ letters; US and Canada horses only). */
export function Career({ name, code }: { name: string; code: IndexCode }) {
  const [state, setState] = useState<{ id: number | null; done: boolean; error: string }>({ id: null, done: false, error: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ id: null, done: false, error: "" });
    if (name.trim().length < 3) {
      setState({ id: null, done: true, error: "" });
      return;
    }
    formFav
      .searchRunners(name.trim().slice(0, 100), code, ctrl.signal)
      .then((r) => {
        if (ctrl.signal.aborted) return;
        // US and Canada horses only (the server already drops the rest): never another country's horse of that name.
        const home = r.results.filter((x) => x.id !== null && x.name?.toLowerCase() === name.toLowerCase() && /^(US|USA|CA|CAN)$/i.test(x.country ?? ""));
        const pick = home.sort((a, b) => (b.lastRaceDate ?? "").localeCompare(a.lastRaceDate ?? ""))[0];
        setState({ id: pick?.id ?? null, done: true, error: "" });
      })
      .catch((e) => !ctrl.signal.aborted && setState({ id: null, done: true, error: e instanceof Error ? e.message : "Stayblz Racing Data couldn't be reached." }));
    return () => ctrl.abort();
  }, [name, code, attempt]);
  if (!state.done) return <p className="sd-muted" role="status">Looking up {name}…</p>;
  if (state.error)
    return (
      <p className="cm-error" role="alert">
        {state.error}{" "}
        <button type="button" className="cm-link" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </p>
    );
  if (state.id === null) return <p className="sd-muted">No US or Canada career record is on file under this name.</p>;
  return (
    <div className="sd-ff-career">
      <RunnerStatsView id={state.id} />
    </div>
  );
}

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
        load={(offset, signal) => formFav.people(kind, { offset, limit: PAGE_SIZE, q: query, codes, countries }, signal)}
        onPage={setMeta}
        idOf={(p) => p.name}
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
      <strong className="sd-title">{person.name}</strong>
      <span className="sd-facts">
        {n(person.rides)} {person.kind === "jockey" ? (person.rides === 1 ? "ride" : "rides") : person.rides === 1 ? "runner" : "runners"} · {n(person.wins)}{" "}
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

