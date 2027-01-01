import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { horseImageUrl, money } from "../community/api";
import { HorseCover } from "../community/horseCover";
import { afterShellBadgeIdle } from "../../shellIdle";
import { dateLabel, ordinal } from "../racing/format";
import { followsApi, type Follow } from "../racing/follows";
import type { Start } from "../racing/types";
import VirtualStable from "../../pages/VirtualStable";
import Modal from "../Modal";
import { TopLayer } from "../community/HorseShare";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import HorseShareSheet from "../../share/HorseShareSheet";
import AiLaunch from "../../ai/AiLaunch";
import { previewFromHorse, type HorseSharePreview } from "../../share/horseLinks";
import AddVirtualHorseDialog, { initials } from "./AddVirtualHorseDialog";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { peekVisit, personalVirtualVisitKey, racingFollowsVisitKey, rememberVisit } from "../../visitCache";
import { horseBreedLabel } from "./breedLabel";
import {
  SOURCE_LABELS,
  dayLabel,
  todayIso,
  virtualHorsePath,
  type VirtualApi,
  type VirtualListHorse,
} from "./api";

type HubFilter = "all" | "horses" | "families" | "people";
type HubHorse = { key: string; name: string; virtual: VirtualListHorse | null; follow: Follow | null };

const FILTERS: { key: HubFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "horses", label: "Horses" },
  { key: "families", label: "Families" },
  { key: "people", label: "People" },
];
const roleLabel: Record<string, string> = { jockey: "Jockey", driver: "Driver", trainer: "Trainer", owner: "Owner" };

function normName(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
function nameOf(f: Follow) {
  return f.horse?.name ?? f.person?.name ?? "Removed record";
}
function sameHorse(virtual: VirtualListHorse, follow: Follow) {
  const id = follow.horse?.id;
  if (!id) return false;
  const ids = [virtual.id, virtual.racingHorseId, virtual.communityHorseId];
  if (virtual.formfav?.runnerId != null) ids.push(String(virtual.formfav.runnerId));
  if (ids.some((value) => value && value === id)) return true;
  const left = normName(virtual.name);
  const right = normName(follow.horse?.name ?? "");
  return left.length > 0 && left === right;
}
function mergeHorses(horses: VirtualListHorse[], follows: Follow[]): HubHorse[] {
  const horseFollows = follows.filter((f) => f.kind === "horse" && f.horse);
  const used = new Set<string>();
  const out: HubHorse[] = [];
  for (const virtual of horses) {
    const follow = horseFollows.find((f) => !used.has(f.id) && sameHorse(virtual, f));
    if (follow) used.add(follow.id);
    out.push({ key: `v:${virtual.id}`, name: virtual.name, virtual, follow: follow ?? null });
  }
  for (const follow of horseFollows) {
    if (used.has(follow.id) || !follow.horse) continue;
    out.push({ key: `f:${follow.id}`, name: follow.horse.name, virtual: null, follow });
  }
  return out;
}
function profileHref(item: HubHorse) {
  if (item.follow?.horse) return `/h/${encodeURIComponent(item.follow.horse.id)}`;
  if (item.virtual?.racingHorseId) return `/h/${encodeURIComponent(item.virtual.racingHorseId)}`;
  if (item.virtual?.communityHorseId) return `/community/horses/${item.virtual.communityHorseId}`;
  if (item.virtual) return virtualHorsePath("personal", item.virtual.id);
  return "/my-racing?tab=virtual";
}
function sharePreview(item: HubHorse): HorseSharePreview {
  const virtual = item.virtual;
  const horse = item.follow?.horse;
  if (virtual) {
    return previewFromHorse({
      name: virtual.name,
      breed: virtual.breed,
      sex: virtual.sex,
      foaledYear: virtual.foaledYear,
      color: virtual.color,
      sire: virtual.sire || horse?.sire,
      dam: virtual.dam || horse?.dam,
      trainer: virtual.race?.trainer ?? virtual.trainer,
      coverImageId: virtual.live?.coverImageId,
      communityHorseId: virtual.communityHorseId,
      racingHorseId: virtual.source === "formfav" ? null : virtual.racingHorseId || horse?.id || null,
      source: virtual.source,
      formfav: virtual.source === "formfav" || virtual.formfav ? { name: virtual.formfav?.name || virtual.name, code: virtual.formfav?.code || "gallops" } : null,
      starts: virtual.race?.starts ?? virtual.live?.starts,
      wins: virtual.race?.wins ?? virtual.live?.wins,
      places: virtual.race?.places ?? virtual.live?.places,
      earningsCents: virtual.live?.earningsCents,
      logCount: virtual.counts.races,
    });
  }
  return previewFromHorse({
    name: horse?.name || item.name,
    breed: horse?.breed,
    sex: horse?.sex,
    foaledYear: horse?.foaled,
    sire: horse?.sire,
    dam: horse?.dam,
    racingHorseId: horse?.id,
  });
}

function StartLine({ label, start, follow }: { label: string; start: Start; follow: Follow }) {
  const other = follow.kind !== "horse";
  const result =
    label === "Last" ? (start.finish === 1 ? "Won" : start.finish ? `${ordinal(start.finish)} of ${start.field}` : "Ran") : null;
  return (
    <p className="vs-hub-line">
      <span className="vs-hub-kicker">{label}</span>
      <Link className="vs-hub-race" to={`/stayblz-data?date=${encodeURIComponent(start.date)}&track=${encodeURIComponent(start.track || start.trackCode)}&race=${encodeURIComponent(String(start.race))}`}>
        {other && <strong>{start.horse.name} · </strong>}
        {result && <strong>{result} · </strong>}
        Race {start.race} · <abbr title={start.track}>{start.trackCode}</abbr> · {dateLabel(start.date, "short")}
      </Link>
    </p>
  );
}

function HorseFacts({ h }: { h: VirtualListHorse }) {
  if (h.source === "formfav") {
    return (
      <>
        <p className="vs-hub-meta">{[horseBreedLabel(h.breed, h.formfav?.code), h.race?.trainer ?? h.trainer].filter(Boolean).join(" · ")}</p>
        {h.race && h.race.starts > 0 ? (
          <p className="vs-hub-stats">
            Last 30 days: {h.race.starts} start{h.race.starts === 1 ? "" : "s"} · {h.race.wins} win{h.race.wins === 1 ? "" : "s"} · {h.race.places} top 3
          </p>
        ) : (
          <p className="vs-hub-meta">No runs in the last 30 days</p>
        )}
        {h.race?.nextEntry && (
          <p className="vs-hub-meta">
            Entered: {h.race.nextEntry.track ?? h.race.nextEntry.slug}
            {h.race.nextEntry.raceNumber ? ` R${h.race.nextEntry.raceNumber}` : ""} · {dayLabel(h.race.nextEntry.date)}
          </p>
        )}
        {h.counts.races > 0 && (
          <p className="vs-hub-meta">
            {h.counts.races} race{h.counts.races === 1 ? "" : "s"} in the log
          </p>
        )}
      </>
    );
  }
  const total = h.counts.workouts + h.counts.races + h.counts.sales + h.counts.notes;
  return (
    <>
      <p className="vs-hub-meta">{SOURCE_LABELS[h.source]}</p>
      {h.live && (
        <p className="vs-hub-stats">
          {h.live.starts} starts · {h.live.wins}-{h.live.places}-{h.live.shows}
          {h.live.earningsCents != null ? ` · ${money(h.live.earningsCents, true)}` : ""}
        </p>
      )}
      <p className="vs-hub-meta">
        {h.counts.workouts > 0 && <span>{h.counts.workouts} workout{h.counts.workouts === 1 ? "" : "s"} · </span>}
        {h.counts.races > 0 && <span>{h.counts.races} race{h.counts.races === 1 ? "" : "s"} · </span>}
        {h.counts.sales > 0 && <span>{h.counts.sales} sale{h.counts.sales === 1 ? "" : "s"} · </span>}
        {h.counts.notes > 0 && <span>{h.counts.notes} note{h.counts.notes === 1 ? "" : "s"}</span>}
        {total === 0 && <span>Nothing logged yet</span>}
      </p>
      {h.lastEntry && <p className="vs-hub-meta">Last entry {dayLabel(h.lastEntry)}</p>}
    </>
  );
}

/**
 * Personal Virtual Stayblz plus everything followed on racing data. A horse that is both tracked and
 * followed is one card. Families and people stay their own cards. Stable lists do not use this.
 */
export default function TrackedHub({
  client,
  listName,
  version,
  onOpen,
}: {
  client: VirtualApi;
  listName: string;
  version: number;
  onOpen: (id: string) => void;
}) {
  const confirm = useConfirm();
  const horsesKey = personalVirtualVisitKey();
  const followsKey = racingFollowsVisitKey();
  const [horses, setHorses] = useState<VirtualListHorse[] | null>(() => peekVisit<VirtualListHorse[]>(horsesKey) ?? null);
  const [follows, setFollows] = useState<Follow[] | null>(() => peekVisit<Follow[]>(followsKey) ?? null);
  const [horsesError, setHorsesError] = useState("");
  const [followsError, setFollowsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<HubFilter>("all");
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [share, setShare] = useState<HorseSharePreview | null>(null);
  const [note, setNote] = useState<HubHorse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [showOlder, setShowOlder] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);

  useEffect(() => {
    if (horses === null) return;
    return afterShellBadgeIdle(() => setMediaReady(true));
  }, [horses]);

  useEffect(() => {
    const c = new AbortController();
    const heldHorses = peekVisit<VirtualListHorse[]>(horsesKey);
    const heldFollows = peekVisit<Follow[]>(followsKey);
    setHorsesError("");
    setFollowsError("");
    if (heldHorses) setHorses(heldHorses);
    else setHorses(null);
    if (heldFollows) setFollows(heldFollows);
    else setFollows(null);
    client
      .list(c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        if (!Array.isArray(r.horses)) throw Error("Your tracked horses couldn't be loaded.");
        rememberVisit(horsesKey, r.horses);
        setHorses(r.horses);
      })
      .catch((e) => {
        if (!c.signal.aborted && !heldHorses) setHorsesError(e instanceof Error ? e.message : "Your tracked horses couldn't be loaded.");
      });
    followsApi
      .list(c.signal)
      .then((d) => {
        if (c.signal.aborted) return;
        const next = Array.isArray(d.follows) ? d.follows : [];
        rememberVisit(followsKey, next);
        setFollows(next);
      })
      .catch((e) => {
        if (!c.signal.aborted && !heldFollows) setFollowsError(e instanceof Error ? e.message : "Your follows could not be loaded.");
      });
    return () => c.abort();
  }, [client, version, attempt, horsesKey, followsKey]);

  // Paint tracked horses as soon as that list returns. Families and people fill in when follows arrive.
  const pending = horses === null && !horsesError;
  const merged = useMemo(() => mergeHorses(horses ?? [], follows ?? []), [horses, follows]);
  const q = filter.trim().toLowerCase();
  const horsesShown = merged.filter((h) => !q || h.name.toLowerCase().includes(q));
  const families = (follows ?? []).filter((f) => f.kind === "family" && (!q || nameOf(f).toLowerCase().includes(q)));
  const people = (follows ?? []).filter((f) => f.kind === "person" && (!q || nameOf(f).toLowerCase().includes(q)));
  const counts: Record<HubFilter, number> = {
    all: merged.length + (follows ?? []).filter((f) => f.kind === "family" || f.kind === "person").length,
    horses: merged.length,
    families: (follows ?? []).filter((f) => f.kind === "family").length,
    people: (follows ?? []).filter((f) => f.kind === "person").length,
  };
  const raceCount = (horses ?? []).filter((h) => h.source === "formfav").length;
  const ownCount = (horses ?? []).length - raceCount;
  const canFilter = merged.length + counts.families + counts.people > 0;
  const showHorses = kind === "all" || kind === "horses";
  const showFamilies = kind === "all" || kind === "families";
  const showPeople = kind === "all" || kind === "people";
  const horsesSettled = horses !== null || !!horsesError;
  const followsSettled = follows !== null || !!followsError;
  const horsesEmpty = horsesSettled && !horsesError && (horses?.length ?? 0) === 0;
  const followsEmpty = followsSettled && !followsError && (follows?.length ?? 0) === 0;
  const noCards = merged.length === 0 && counts.families === 0 && counts.people === 0;
  const showEmpty = horsesSettled && followsSettled && noCards && !q && (horsesEmpty || followsEmpty);

  async function unfollow(f: Follow) {
    const target = f.horse?.id ?? f.person?.id;
    if (!target || busy) return;
    setBusy(f.id);
    setNotice("");
    try {
      await followsApi.set(f.kind, target, false);
      setFollows((old) => (old ?? []).filter((x) => x.id !== f.id));
      setNotice(`Stopped following ${f.kind === "family" ? `${nameOf(f)}'s family` : nameOf(f)}.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "That couldn't be changed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function removeHorse(item: HubHorse) {
    if (!item.virtual || busy) return;
    const ok = await confirm({
      title: `Remove ${item.name} from Virtual Stayblz?`,
      message: "Its logged workouts, races, sales entries and notes are removed too.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(item.virtual.id);
    setNotice("");
    try {
      await client.remove(item.virtual.id);
      setHorses((old) => (old ?? []).filter((h) => h.id !== item.virtual!.id));
      setNotice(`${item.name} was removed from Virtual Stayblz.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "This horse couldn't be removed.");
    } finally {
      setBusy(null);
    }
  }

  async function saveNote(body: string) {
    if (!note) return;
    const text = body.trim();
    if (!text) throw Error("Write the note first.");
    if (note.virtual) {
      await client.addEntry(note.virtual.id, { kind: "note", entryDate: todayIso(), title: note.name, notes: text });
      setNotice(`Note saved on ${note.name}.`);
    } else {
      await api.post("/api/my-racing/notes", { title: note.name, body: text });
      setNotice(`Note saved in My notes for ${note.name}.`);
    }
    setNote(null);
  }

  return (
    <section className="vs-hub vs-list" aria-label={listName}>
      {!pending && (
        <div className="vs-kinds" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" className="vs-kind" aria-pressed={kind === f.key} onClick={() => setKind(f.key)}>
              {f.label} <span className="vs-kind-count">{counts[f.key]}</span>
            </button>
          ))}
        </div>
      )}

      <div className="vs-toolbar">
        {canFilter && (
          <label className="vs-field vs-filter">
            <span className="vs-sr">Filter tracked horses</span>
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" maxLength={60} />
          </label>
        )}
        <button type="button" className="vs-btn vs-btn-primary" onClick={() => setAdding(true)}>+ Add horse</button>
      </div>

      {horsesError && (
        <p className="form-error" role="alert">
          {horsesError}{" "}
          <button type="button" className="vs-hub-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {followsError && (
        <p className="form-error" role="alert">
          {followsError}{" "}
          <button type="button" className="vs-hub-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}

      {pending ? (
        <p className="vs-muted" aria-busy="true">Loading your Virtual Stayblz…</p>
      ) : showEmpty ? (
        <div className="vs-empty">
          {horsesEmpty && <h3>No horses tracked yet</h3>}
          {followsEmpty && (
            <p>
              <strong>You're not following anything yet.</strong> Open a horse or person from the racing pages and press Follow, or add a horse here.
            </p>
          )}
          <div className="vs-hub-links">
            <Link className="vs-hub-pill" to="/stayblz-data/entries">Entries</Link>
            <Link className="vs-hub-pill" to="/stayblz-data/results">Results</Link>
            <Link className="vs-hub-pill" to="/stayblz-data?tab=stats">Leaders</Link>
          </div>
        </div>
      ) : (
        <>
          {showHorses && horsesShown.length === 0 && kind === "horses" && (
            <p className="vs-hub-quiet">
              {q ? `No tracked horses match “${filter.trim()}”.` : "No horses in Virtual Stayblz yet. Add one, or follow a horse from its racing page."}
            </p>
          )}
          {showHorses && horsesShown.length > 0 && (
            <ul className="vs-cards">
              {horsesShown.map((item, index) => {
                return (
                  <li key={item.key} className="vs-hub-card">
                    <div className="vs-hub-top">
                      <span className="vs-avatar" aria-hidden="true">
                        {mediaReady && item.virtual?.live?.coverImageId ? <HorseCover src={horseImageUrl(item.virtual.live.coverImageId)} eager={index < 2} /> : initials(item.name)}
                      </span>
                      <div className="vs-hub-copy">
                        <p className="vs-hub-kicker">Horse</p>
                        <h3>
                          <Link className="vs-hub-name" to={profileHref(item)}>{item.name}</Link>
                        </h3>
                        <HorsePedigreeLine horse={{ sire: item.follow?.horse?.sire || item.virtual?.sire, dam: item.follow?.horse?.dam || item.virtual?.dam, damSire: item.follow?.horse?.damSire || item.virtual?.damSire }} />
                        {item.virtual && <HorseFacts h={item.virtual} />}
                        {item.follow?.next && <StartLine label="Next" start={item.follow.next} follow={item.follow} />}
                        {item.follow?.last && <StartLine label="Last" start={item.follow.last} follow={item.follow} />}
                        {item.follow && !item.follow.next && !item.follow.last && !item.virtual?.race?.nextEntry && (
                          <p className="vs-hub-quiet">No published starts yet.</p>
                        )}
                      </div>
                    </div>
                    <div className="vs-hub-actions">
                      <AiLaunch
                        tool="race-briefing"
                        label="AI Race Briefing"
                        prefill={{
                          horse: item.name,
                          race: item.follow?.next?.raceName || "",
                          raceNumber: item.follow?.next ? String(item.follow.next.race) : item.virtual?.race?.nextEntry?.raceNumber != null ? String(item.virtual.race.nextEntry.raceNumber) : "",
                          track: item.follow?.next?.track || item.virtual?.race?.nextEntry?.track || "",
                          date: item.follow?.next?.date || item.virtual?.race?.nextEntry?.date || "",
                          distance: item.follow?.next?.distance || "",
                          raceClass: item.follow?.next?.type || "",
                          surface: item.follow?.next?.surface || "",
                          runners: item.follow?.next ? String(item.follow.next.field) : "",
                          mode: item.follow?.next?.status === "official" ? "post_race" : "pre_race",
                          source: "virtual-stayblz",
                        }}
                      />
                      <button type="button" className="vs-hub-btn" aria-label={`Share ${item.name}`} onClick={() => setShare(sharePreview(item))}>
                        Share horse
                      </button>
                      <button type="button" className="vs-hub-btn" onClick={() => setNote(item)}>Note</button>
                      <Link className="vs-hub-btn" to="/account/notifications">Notifications</Link>
                      {item.follow && (
                        <button type="button" className="vs-hub-btn" disabled={busy === item.follow.id} onClick={() => void unfollow(item.follow!)}>
                          {busy === item.follow.id ? "Saving…" : "Unfollow"}
                        </button>
                      )}
                      {item.virtual?.canRemove && (
                        <button type="button" className="vs-hub-btn" disabled={busy === item.virtual.id} onClick={() => void removeHorse(item)}>
                          {busy === item.virtual.id ? "Removing…" : "Remove"}
                        </button>
                      )}
                      {item.virtual && (
                        <button type="button" className="vs-hub-btn" onClick={() => onOpen(item.virtual!.id)}>Open</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {showFamilies && families.length === 0 && kind === "families" && (
            <p className="vs-hub-quiet">No families followed yet. Open a horse's racing page and press Follow family.</p>
          )}
          {showFamilies && families.length > 0 && (
            <ul className="vs-hub-rest">
              {families.map((f) => (
                <FollowCard key={f.id} follow={f} busy={busy === f.id} onUnfollow={() => void unfollow(f)} />
              ))}
            </ul>
          )}

          {showPeople && people.length === 0 && kind === "people" && (
            <p className="vs-hub-quiet">No people followed yet. Open a jockey, driver, trainer, or owner and press Follow.</p>
          )}
          {showPeople && people.length > 0 && (
            <ul className="vs-hub-rest">
              {people.map((f) => (
                <FollowCard key={f.id} follow={f} busy={busy === f.id} onUnfollow={() => void unfollow(f)} />
              ))}
            </ul>
          )}

          {kind === "all" && q && horsesShown.length + families.length + people.length === 0 && (
            <p className="vs-hub-quiet">No tracked horses match “{filter.trim()}”.</p>
          )}
        </>
      )}

      {notice && (
        <p className="vs-hub-quiet" role="status">{notice}</p>
      )}

      <p className="vs-hub-foot">
        Alerts arrive in the bell and on this device.
        <Link className="vs-hub-pill" to="/account/notifications">Notifications</Link>
      </p>

      {ownCount >= 300 && <p className="vs-muted">This list is full (300 horses, not counting race horses). Remove some to add more.</p>}
      {raceCount >= 300 && <p className="vs-muted">You're tracking the most race horses a list can hold (300). Remove some to track others.</p>}

      <details className="vs-hub-older" onToggle={(e) => setShowOlder((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Earlier racing records you follow</summary>
        {showOlder && <VirtualStable embedded legacy />}
      </details>

      {share && <HorseShareSheet horse={share} onClose={() => setShare(null)} />}
      {note && <NoteSheet item={note} onClose={() => setNote(null)} onSave={saveNote} />}
      {adding && (
        <AddVirtualHorseDialog
          client={client}
          listName={listName}
          onClose={() => setAdding(false)}
          onAdded={(h) => {
            setAdding(false);
            setAttempt((n) => n + 1);
            onOpen(h.id);
          }}
        />
      )}
    </section>
  );
}

function FollowCard({ follow, busy, onUnfollow }: { follow: Follow; busy: boolean; onUnfollow: () => void }) {
  const horse = follow.horse;
  const person = follow.person;
  const to = horse ? `/h/${encodeURIComponent(horse.id)}` : person ? `/stayblz-data?tab=stats&q=${encodeURIComponent(person.name)}` : null;
  const label = follow.kind === "family" ? "Family" : roleLabel[person?.kind ?? ""] ?? "Person";
  const detail =
    follow.kind === "family"
      ? `Family · ${follow.relatives ? `${follow.relatives} relative${follow.relatives === 1 ? "" : "s"} on Stayblz` : "no relatives on Stayblz yet"}`
      : null;
  return (
    <li className="vs-hub-card">
      <div className="vs-hub-copy">
        <p className="vs-hub-kicker">{label}</p>
        <h3>{to ? <Link className="vs-hub-name" to={to}>{nameOf(follow)}</Link> : nameOf(follow)}</h3>
        {detail && <p className="vs-hub-meta">{detail}</p>}
        {follow.kind === "family" && horse ? <HorsePedigreeLine horse={horse} /> : null}
        {follow.next && <StartLine label="Next" start={follow.next} follow={follow} />}
        {follow.last && <StartLine label="Last" start={follow.last} follow={follow} />}
        {!follow.next && !follow.last && <p className="vs-hub-quiet">No published starts yet.</p>}
      </div>
      <div className="vs-hub-actions">
        <button type="button" className="vs-hub-btn" disabled={busy || !(horse || person)} onClick={onUnfollow}>
          {busy ? "Saving…" : "Unfollow"}
        </button>
      </div>
    </li>
  );
}

function NoteSheet({
  item,
  onClose,
  onSave,
}: {
  item: HubHorse;
  onClose: () => void;
  onSave: (body: string) => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your note could not be saved.");
      setSaving(false);
    }
  }
  return (
    <TopLayer>
      <Modal label={`Note on ${item.name}`} className="gx-layer vs-note" onClose={onClose}>
        <DialogHead kicker="Note" title={item.name} onClose={onClose} />
        <form className="vs-note-form" onSubmit={(e) => void submit(e)}>
          <p className="vs-hub-quiet">
            {item.virtual ? "This note is saved on the horse in Virtual Stayblz." : "This note is saved in My notes."}
          </p>
          <label className="vs-field">
            <span className="vs-sr">Your note</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={5} placeholder={`A note about ${item.name}`} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="vs-note-actions">
            <button type="button" className="vs-btn" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="vs-btn vs-btn-primary" disabled={saving}>{saving ? "Saving…" : "Save note"}</button>
          </div>
        </form>
      </Modal>
    </TopLayer>
  );
}
