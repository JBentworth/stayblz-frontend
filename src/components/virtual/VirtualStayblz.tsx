import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useWorkspace } from "../../workspace";
import { horseImageUrl, money } from "../community/api";
import { HorseCover } from "../community/horseCover";
import { afterShellBadgeIdle } from "../../shellIdle";
import PublicHorsesPanel from "./PublicHorsesPanel";
// Race data (Stayblz Data's FormFav code) loads only when Public horses is opened.
const RacingHorsesPanel = lazy(() => import("./RacingHorsesPanel"));
import AddVirtualHorseDialog, { initials } from "./AddVirtualHorseDialog";
import TrackedHub from "./TrackedHub";
import HorseShareSheet from "../../share/HorseShareSheet";
import AiLaunch from "../../ai/AiLaunch";
import { previewFromHorse } from "../../share/horseLinks";
import VirtualHorseDetail from "./VirtualHorseDetail";
import { SOURCE_LABELS, dayLabel, useVirtualApis, type VirtualApi, type VirtualListHorse, type VirtualMode } from "./api";
import { horseBreedLabel } from "./breedLabel";
import { peekVisit, rememberVisit, virtualListVisitKey } from "../../visitCache";
import "./virtual.css";

/**
 * Virtual Stayblz: horses you (personal) or your stable (stable) track without owning them. Two tabs (user,
 * 2026-12-01): one tracked list (race-data horses included), and Public horses = members' horses + US & Canada race
 * horses, narrowed with Show.
 * Search params: `vtab=public` for Public horses, `vshow=members|race` (none = All), `horse=<id>` to open a tracked
 * horse. Old links with `vtab=racing` (the former Racing horses tab) still land: with `horse=` on that tracked horse,
 * without it on Public horses → Race horses. Other params (like My racing's `tab`) are kept.
 */
type Show = "all" | "members" | "race";
export default function VirtualStayblz({ mode }: { mode: VirtualMode }) {
  const apis = useVirtualApis();
  const client = apis[mode];
  const { active } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("vtab");
  const horseId = params.get("horse");
  const legacyRacing = rawTab === "racing";
  const vtab = rawTab === "public" || (legacyRacing && !horseId) ? "public" : "tracked";
  const rawShow = params.get("vshow");
  const show: Show = legacyRacing ? "race" : rawShow === "members" || rawShow === "race" ? rawShow : "all";
  const [listVersion, setListVersion] = useState(0);

  const update = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: false },
    );

  // The address shows the new form for an old Racing horses link.
  useEffect(() => {
    if (!legacyRacing) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (next.get("horse")) next.delete("vtab");
        else {
          next.set("vtab", "public");
          next.set("vshow", "race");
        }
        return next;
      },
      { replace: true },
    );
  }, [legacyRacing]);

  // Switching stables closes a horse from the previous stable's list.
  const stableId = active?.id ?? null;
  const lastStable = useRef(stableId);
  useEffect(() => {
    if (mode === "stable" && lastStable.current !== stableId && horseId) update({ horse: null });
    lastStable.current = stableId;
  }, [stableId]);

  const listName = mode === "personal" ? "My Virtual Stayblz" : `${active?.name ?? "Team"} · Virtual Stayblz`;

  return (
    <div className="vs">
      <div className="vs-intro">
        <span className="vs-kicker">{mode === "personal" ? "Private to your account" : `Shared with ${active?.name ?? "your stable"}`}</span>
        <p>
          {mode === "personal"
            ? "Horses, families, and people you track."
            : "Track horses you don't own: rivals, prospects and sale candidates. Follow their performance, workouts, races and sales entries together with your team."}
        </p>
      </div>

      <div className="vs-seg vs-tabs" role="tablist" aria-label="Virtual Stayblz">
        <button type="button" role="tab" aria-selected={vtab === "tracked"} className="vs-seg-btn" onClick={() => update({ vtab: null, vshow: null, horse: null })}>
          {mode === "personal" ? "My tracked horses" : "Team tracked horses"}
        </button>
        <button type="button" role="tab" aria-selected={vtab === "public"} className="vs-seg-btn" onClick={() => update({ vtab: "public", horse: null })}>
          Public horses
        </button>
      </div>

      {vtab === "public" ? (
        <PublicTab
          key={mode === "stable" ? stableId ?? "none" : "me"}
          client={client}
          mode={mode}
          show={show}
          onShow={(next) => update({ vshow: next === "all" ? null : next })}
          onOpenTracked={(id) => update({ vtab: null, vshow: null, horse: id })}
        />
      ) : horseId ? (
        <VirtualHorseDetail
          key={`${stableId}:${horseId}`}
          client={client}
          mode={mode}
          id={horseId}
          onBack={() => update({ horse: null })}
          onChanged={() => setListVersion((v) => v + 1)}
        />
      ) : mode === "personal" ? (
        <TrackedHub
          key="me"
          client={client}
          listName={listName}
          version={listVersion}
          onOpen={(id) => update({ horse: id, vtab: null, vshow: null })}
        />
      ) : (
        <VirtualHorseList
          key={stableId ?? "none"}
          client={client}
          mode={mode}
          listName={listName}
          version={listVersion}
          onOpen={(id) => update({ horse: id, vtab: null, vshow: null })}
        />
      )}
    </div>
  );
}

const SHOWS: { value: Show; label: string }[] = [
  { value: "all", label: "All" },
  { value: "members", label: "Members' horses" },
  { value: "race", label: "Race horses" },
];

/**
 * Public horses: members' horses (their inventory, made visible to everyone) and US & Canada race horses, from one
 * search. Show narrows it to one of them, and only then are that source's own filters offered (hidden filters never
 * narrow the All view).
 */
function PublicTab({
  client,
  mode,
  show,
  onShow,
  onOpenTracked,
}: {
  client: VirtualApi;
  mode: VirtualMode;
  show: Show;
  onShow: (show: Show) => void;
  onOpenTracked: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const both = show === "all";
  return (
    <section className="vs-public-tab" aria-label="Public horses">
      <div className="vs-psearch">
        <label className="vs-field vs-grow">
          <span className="vs-sr">Search public horses by name</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search horses by name" maxLength={60} />
        </label>
      </div>
      <div className="vs-seg vs-show" role="radiogroup" aria-label="Show">
        {SHOWS.map((s) => (
          <button key={s.value} type="button" role="radio" aria-checked={show === s.value} className="vs-seg-btn" onClick={() => onShow(s.value)}>
            {s.label}
          </button>
        ))}
      </div>
      {show !== "race" && (
        <div className="vs-source">
          {both && <h3 className="vs-list-head">Members' horses</h3>}
          <PublicHorsesPanel q={q} filters={show === "members"} />
        </div>
      )}
      {show !== "members" && (
        <div className="vs-source">
          {both && <h3 className="vs-list-head">Race horses</h3>}
          <Suspense fallback={<p className="vs-muted" aria-busy="true">Loading race horses…</p>}>
            <RacingHorsesPanel client={client} mode={mode} q={q} filters={show === "race"} onOpenTracked={onOpenTracked} />
          </Suspense>
        </div>
      )}
    </section>
  );
}

function VirtualHorseList({
  client,
  mode,
  listName,
  version,
  onOpen,
}: {
  client: VirtualApi;
  mode: VirtualMode;
  listName: string;
  version: number;
  onOpen: (id: string) => void;
}) {
  const { active } = useWorkspace();
  const cacheKey = mode === "stable" && active?.id ? virtualListVisitKey(active.id) : "";
  const clientRef = useRef(client);
  clientRef.current = client;
  const [horses, setHorses] = useState<VirtualListHorse[] | null>(() => (cacheKey ? peekVisit<VirtualListHorse[]>(cacheKey) ?? null : null));
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [share, setShare] = useState<VirtualListHorse | null>(null);
  const [mediaReady, setMediaReady] = useState(false);

  useEffect(() => {
    if (horses === null) return;
    return afterShellBadgeIdle(() => setMediaReady(true));
  }, [horses]);

  useEffect(() => {
    const c = new AbortController();
    const held = cacheKey ? peekVisit<VirtualListHorse[]>(cacheKey) : undefined;
    if (held) setHorses(held);
    setError("");
    clientRef.current
      .list(c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        if (!Array.isArray(r.horses)) throw Error("Your tracked horses couldn't be loaded.");
        if (cacheKey) rememberVisit(cacheKey, r.horses);
        setHorses(r.horses);
      })
      .catch((e) => !c.signal.aborted && !held && setError(e instanceof Error ? e.message : "Your tracked horses couldn't be loaded."));
    return () => c.abort();
  }, [version, reload, cacheKey]);

  // One list (user, 2026-12-01): race-data horses sit with the rest, newest first as the server sends them.
  const match = (h: VirtualListHorse) => {
    const f = filter.trim().toLowerCase();
    return !f || h.name.toLowerCase().includes(f);
  };
  const shown = (horses ?? []).filter(match);
  // The server keeps two allowances: 300 race-data horses and 300 others.
  const raceCount = (horses ?? []).filter((h) => h.source === "formfav").length;
  const ownCount = (horses ?? []).length - raceCount;

  return (
    <section className="vs-list" aria-label={listName}>
      <div className="vs-toolbar">
        {!!horses?.length && (
          <label className="vs-field vs-filter">
            <span className="vs-sr">Filter tracked horses</span>
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" maxLength={60} />
          </label>
        )}
        <button type="button" className="vs-btn vs-btn-primary" onClick={() => setAdding(true)}>+ Add horse</button>
      </div>

      {error ? (
        <div>
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="vs-btn" onClick={() => setReload((v) => v + 1)}>Try again</button>
        </div>
      ) : horses === null ? (
        <div className="vs-skel" role="status" aria-label="Loading tracked horses">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} />
          ))}
        </div>
      ) : horses.length === 0 ? (
        <div className="vs-empty">
          <h3>No horses tracked yet</h3>
          <p>
            Add a horse from <strong>Public horses</strong> (members' horses and US and Canada race horses), from a horse shared in Feeds,
            or type one in by hand.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="vs-muted">No tracked horses match “{filter.trim()}”.</p>
      ) : (
        <ul className="vs-cards">
          {shown.map((h, index) => (
            <li key={h.id} className="vs-card-wrap">
              <button type="button" className="vs-card" onClick={() => onOpen(h.id)}>
                <span className="vs-avatar" aria-hidden="true">
                  {mediaReady && h.live?.coverImageId ? <HorseCover src={horseImageUrl(h.live.coverImageId)} eager={index < 2} /> : initials(h.name)}
                </span>
                {h.source === "formfav" ? <RaceCardBody h={h} /> : <CardBody h={h} />}
              </button>
              <button
                type="button"
                className="vs-share"
                aria-label={`Share ${h.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setShare(h);
                }}
              >
                <ShareGlyph />
              </button>
              <AiLaunch
                tool="race-briefing"
                label="AI Race Briefing"
                prefill={{
                  horse: h.name,
                  raceNumber: h.race?.nextEntry?.raceNumber != null ? String(h.race.nextEntry.raceNumber) : "",
                  track: h.race?.nextEntry?.track ?? "",
                  date: h.race?.nextEntry?.date ?? "",
                  source: "virtual-stayblz",
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {ownCount >= 300 && <p className="vs-muted">This list is full (300 horses, not counting race horses). Remove some to add more.</p>}
      {raceCount >= 300 && <p className="vs-muted">You're tracking the most race horses a list can hold (300). Remove some to track others.</p>}

      {share && (
        <HorseShareSheet
          horse={previewFromHorse({
            name: share.name,
            breed: share.breed,
            sex: share.sex,
            foaledYear: share.foaledYear,
            color: share.color,
            sire: share.sire,
            dam: share.dam,
            trainer: share.race?.trainer ?? share.trainer,
            coverImageId: share.live?.coverImageId,
            communityHorseId: share.communityHorseId,
            racingHorseId: share.source === "formfav" ? null : share.racingHorseId,
            source: share.source,
            formfav: share.source === "formfav" || share.formfav ? { name: share.formfav?.name || share.name, code: share.formfav?.code || "gallops" } : null,
            starts: share.race?.starts ?? share.live?.starts,
            wins: share.race?.wins ?? share.live?.wins,
            places: share.race?.places ?? share.live?.places,
            earningsCents: share.live?.earningsCents,
            logCount: share.counts.races,
          })}
          onClose={() => setShare(null)}
        />
      )}
      {adding && (
        <AddVirtualHorseDialog
          client={client}
          listName={listName}
          onClose={() => setAdding(false)}
          onAdded={(h) => {
            setAdding(false);
            setReload((v) => v + 1);
            onOpen(h.id);
          }}
        />
      )}
      <p className="vs-foot vs-muted">
        {mode === "personal"
          ? "Owners aren't told when you track their horse. Only you can see this list."
          : "Everyone in this stable can see this list and log entries. Owners of tracked horses aren't told."}
      </p>
    </section>
  );
}

/** A horse added by hand, from Feeds/Public horses (members' horses) or the earlier racing records. */
function ShareGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" />
    </svg>
  );
}

function CardBody({ h }: { h: VirtualListHorse }) {
  const total = h.counts.workouts + h.counts.races + h.counts.sales + h.counts.notes;
  return (
    <span className="vs-card-body">
      <span className={`vs-badge is-${h.source}`}>{SOURCE_LABELS[h.source]}</span>
      <strong>{h.name}</strong>
      <small>{[h.breed, h.sire && h.dam ? `${h.sire} – ${h.dam}` : h.sire || h.dam].filter(Boolean).join(" · ") || "No details yet"}</small>
      {h.live && (
        <small className="vs-card-stats">
          {h.live.starts} starts · {h.live.wins}-{h.live.places}-{h.live.shows}
          {h.live.earningsCents != null ? ` · ${money(h.live.earningsCents, true)}` : ""}
        </small>
      )}
      <span className="vs-chips">
        {h.counts.workouts > 0 && <span>{h.counts.workouts} workout{h.counts.workouts === 1 ? "" : "s"}</span>}
        {h.counts.races > 0 && <span>{h.counts.races} race{h.counts.races === 1 ? "" : "s"}</span>}
        {h.counts.sales > 0 && <span>{h.counts.sales} sale{h.counts.sales === 1 ? "" : "s"}</span>}
        {h.counts.notes > 0 && <span>{h.counts.notes} note{h.counts.notes === 1 ? "" : "s"}</span>}
        {total === 0 && <span className="is-quiet">Nothing logged yet</span>}
      </span>
      {h.lastEntry && <small className="vs-muted">Last entry {dayLabel(h.lastEntry)}</small>}
    </span>
  );
}

/** A US & Canada race horse: its last 30 days and next entry from race data. */
function RaceCardBody({ h }: { h: VirtualListHorse }) {
  return (
    <span className="vs-card-body">
      <span className="vs-badge is-formfav">{SOURCE_LABELS.formfav}</span>
      <strong>{h.name}</strong>
      <small>{[horseBreedLabel(h.breed, h.formfav?.code), h.race?.trainer ?? h.trainer].filter(Boolean).join(" · ")}</small>
      {h.race && h.race.starts > 0 ? (
        <small className="vs-card-stats">
          Last 30 days: {h.race.starts} start{h.race.starts === 1 ? "" : "s"} · {h.race.wins} win{h.race.wins === 1 ? "" : "s"} · {h.race.places} top 3
        </small>
      ) : (
        <small className="vs-muted">No runs in the last 30 days</small>
      )}
      {h.race?.nextEntry && (
        <span className="vs-chips">
          <span>
            Entered: {h.race.nextEntry.track ?? h.race.nextEntry.slug}
            {h.race.nextEntry.raceNumber ? ` R${h.race.nextEntry.raceNumber}` : ""} · {dayLabel(h.race.nextEntry.date)}
          </span>
        </span>
      )}
      {h.counts.races > 0 && <small className="vs-muted">{h.counts.races} race{h.counts.races === 1 ? "" : "s"} in the log</small>}
    </span>
  );
}
