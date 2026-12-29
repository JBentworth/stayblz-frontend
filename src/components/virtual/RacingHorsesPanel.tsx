import { useEffect, useState } from "react";
import { dateLabel, ordinal } from "../racing/format";
import { HorseDialog, codeLabel } from "../stayblz-data/FormFavLists";
import { RaceDialog, StatsDialog } from "../stayblz-data/formfavDialogs";
import { COUNTRIES, Toggles, regionName, savedRacingNote, type StatsTarget } from "../stayblz-data/formfavUi";
import type { Country, IndexCode, ListMeta, ListPage, RaceWhere } from "../stayblz-data/formfavApi";
import PagedList from "../stayblz-data/PagedList";
import type { RacingHorseRow, VirtualApi, VirtualMode } from "./api";
import AddToVirtualButton from "./AddToVirtualButton";
import OneTapFollowButton from "./OneTapFollowButton";
import "../stayblz-data/stayblz-data.css";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

/**
 * Virtual Stayblz → Public horses → race horses: race-data horses (US and Canada race cards, about the last 30 days
 * and the next 1–2), most followed on Stayblz first, then A–Z. Searched by `q` (Public horses' search box); with
 * `filters`, also by code, country and "Tracking only". Track asks which list (My Virtual Stayblz or Team · the selected
 * stable; user, 2026-12-01). Tracking adds it to that list with the other horses, keeps its details and race log up to
 * date, and sends alerts when it's entered, scratched or has run.
 */
const PAGE_SIZE = 20;
const CODES: { value: IndexCode; key: string; label: string }[] = [
  { value: "gallops", key: "gallops", label: "Gallops" },
  { value: "harness", key: "harness", label: "Harness" },
];
const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");
const keyOf = (r: { name: string; code: string }) => `${r.code}|${r.name.toLowerCase()}`;

export default function RacingHorsesPanel({
  client,
  mode,
  q,
  filters,
  onOpenTracked,
  oneTapFollow = false,
}: {
  client: VirtualApi;
  mode: VirtualMode;
  q: string;
  filters: boolean;
  onOpenTracked: (id: string) => void;
  oneTapFollow?: boolean;
}) {
  const [query, setQuery] = useState(q.trim());
  const [codes, setCodes] = useState<IndexCode[]>(["gallops", "harness"]);
  const [countries, setCountries] = useState<Country[]>(["us", "ca"]);
  const [tracking, setTracking] = useState(false);
  const [meta, setMeta] = useState<ListMeta | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Tracked in this page's own list from here since the list loaded (the list itself isn't reloaded for that).
  const [added, setAdded] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<{ name: string; code: IndexCode; card?: import("../../share/horseCardFacts").HorseCardFacts } | null>(null);
  const [race, setRace] = useState<RaceWhere | null>(null);
  const [stats, setStats] = useState<StatsTarget | null>(null);
  // Hidden filters never narrow the list.
  useEffect(() => {
    if (filters) return;
    setCodes(["gallops", "harness"]);
    setCountries(["us", "ca"]);
    setTracking(false);
  }, [filters]);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const trackedId = (r: { name: string; code: string; trackingId?: string | null }) => r.trackingId ?? added[keyOf(r)] ?? null;

  // Only an add to this page's own list (personal or team) marks the row "Tracking".
  const onAdded = (name: string, code: IndexCode) => (list: VirtualMode, id: string) => {
    if (list === mode) setAdded((a) => ({ ...a, [keyOf({ name, code })]: id }));
  };

  return (
    <section className="vs-racing" aria-label="Racing horses">
      {filters && <div className="cm-toolbar gx-glass sd-ff-toolbar vs-rtoolbar">
        <Toggles label="Code" options={CODES} value={codes} onChange={setCodes} />
        <Toggles label="Country" options={COUNTRIES} value={countries} onChange={setCountries} />
        <label className="vs-check">
          <input type="checkbox" checked={tracking} onChange={(e) => setTracking(e.target.checked)} />
          <span>{mode === "personal" ? "Tracking only" : "Team tracking only"}</span>
        </label>
      </div>}
      {meta && (
        <p className="sd-ff-coverage" role="note">
          {savedRacingNote(meta) ? (
            savedRacingNote(meta)
          ) : meta.building ? (
            <>
              Still gathering the last 30 days of racing, so this list may be short.{" "}
              <button type="button" className="cm-link" onClick={() => setAttempt((a) => a + 1)}>
                Refresh
              </button>
            </>
          ) : (
            `US and Canada race cards, ${shortDay(meta.coverage.from)} – ${shortDay(meta.coverage.to)}. Most followed first. Updates about every 30 minutes.`
          )}
        </p>
      )}
      <PagedList<RacingHorseRow, ListPage<RacingHorseRow>>
        key={`racing|${mode}|${codes}|${countries}|${query}|${tracking}|${attempt}`}
        load={(offset, signal) => client.racingHorses({ offset, limit: PAGE_SIZE, q: query, codes, countries, tracking }, signal)}
        onPage={setMeta}
        idOf={(h) => keyOf(h)}
        noun="racing horses"
        empty={tracking ? "No racing horses tracked yet" : meta?.building ? "Gathering horses…" : "No racing horses match"}
        emptyHint={
          tracking
            ? "Turn off “Tracking only” and choose Track on a horse to follow it here."
            : meta?.building
              ? "The list fills in as the last 30 days are read. Try Refresh in a minute."
              : "Try another name, code or country."
        }
        render={(h) => {
          const id = trackedId(h);
          return (
            <article className="sd-card gx-glass sd-ff-row vs-rcard" data-horse={h.name}>
              <span className="sd-track">
                {h.countries.length ? `${h.countries.map(regionName).join(" · ")} · ` : ""}
                {codeLabel(h.code)}
              </span>
              <button type="button" className="vs-rname" onClick={() => (id ? onOpenTracked(id) : setOpen({ name: h.name, code: h.code }))}>
                <strong className="sd-title">{h.name}</strong>
                <HorsePedigreeLine horse={h} />
              </button>
              <span className="vs-rpills">
                <span className="vs-followers" aria-label={`${h.followers} following on Stayblz`}>
                  {h.followers} following
                </span>
                {id && <span className="vs-badge is-formfav">Tracking</span>}
              </span>
              {h.noRecentRuns ? (
                <span className="sd-facts">No runs in the last 30 days</span>
              ) : (
                <>
                  <span className="sd-facts">
                    {h.starts} {h.starts === 1 ? "start" : "starts"} · {h.wins} {h.wins === 1 ? "win" : "wins"} · {h.places} top 3
                    {h.trainer ? ` · ${h.trainer}` : ""}
                  </span>
                  {h.lastStart && (
                    <span className="sd-facts">
                      Last: {h.lastStart.position ? ordinal(h.lastStart.position) : "ran"} at {h.lastStart.track ?? h.lastStart.slug} · {shortDay(h.lastStart.date)}
                    </span>
                  )}
                  {h.nextEntry && (
                    <span className="sd-pill sd-ff-next">
                      Entered: {h.nextEntry.track ?? h.nextEntry.slug} R{h.nextEntry.raceNumber} · {shortDay(h.nextEntry.date)}
                    </span>
                  )}
                </>
              )}
              <span className="vs-rcard-actions">
                {id && (
                  <button type="button" className="vs-btn" onClick={() => onOpenTracked(id)}>
                    Open
                  </button>
                )}
                {oneTapFollow && (
                  <OneTapFollowButton
                    target={{ formfav: { name: h.name, code: h.code } }}
                    name={h.name}
                    onFollowed={(id) => {
                      if (id) onAdded(h.name, h.code)(mode, id);
                    }}
                  />
                )}
                <AddToVirtualButton compact target={{ formfav: { name: h.name, code: h.code } }} name={h.name} onAdded={onAdded(h.name, h.code)} />
              </span>
            </article>
          );
        }}
      />
      <p className="vs-foot vs-muted">
        Tracked race horses show in {mode === "personal" ? "My" : "Team"} tracked horses with the other horses. Their details and race log update
        from race data, and you get alerts when they're entered, scratched or have run. Stayblz Racing Data.
      </p>
      {open && (
        <HorseDialog
          name={open.name}
          code={open.code}
          card={open.card}
          onClose={() => setOpen(null)}
          onRace={(where) => {
            setOpen(null);
            setRace(where);
          }}
          extra={
            <div className="vs-rdialog-actions">
              <AddToVirtualButton target={{ formfav: { name: open.name, code: open.code } }} name={open.name} onAdded={onAdded(open.name, open.code)} />
            </div>
          }
        />
      )}
      {race && (
        <RaceDialog
          where={race}
          onClose={() => setRace(null)}
          onStats={(t) => {
            setRace(null);
            setStats(t);
          }}
          onHorse={(h) => {
            setRace(null);
            setOpen(h);
          }}
        />
      )}
      {stats && <StatsDialog target={stats} onClose={() => setStats(null)} />}
    </section>
  );
}
