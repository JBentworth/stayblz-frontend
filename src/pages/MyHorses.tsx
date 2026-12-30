import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { rememberListReturn, useRestoreListScroll } from "../listReturn";
import { previewFromHorse } from "../share/horseLinks";
import HorseInvites from "../components/community/HorseInvites";
import { HorseCard, Icon, Skeletons, Empty } from "../components/community/ui";
import { useAuth } from "../auth";
import { prefetchRouteData } from "../routeDataPrefetch";
import {
  community,
  errorText,
  money,
  STATUS_LABELS,
  type Horse,
  type HorseDetail,
  type HorseStats,
  type HorseStatus,
  type Person,
  type Settings,
  type Visibility,
} from "../components/community/api";
import { useFeatures } from "../features/flags";
import { displayBreed } from "../displayBreed";
import { care, PROVIDER_LABEL, ACCESS_LABEL } from "../care/api";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import OwnerHandoffs from "../handoff/OwnerHandoffs";
import ShareBarnToggle from "../horses/ShareBarnToggle";
import Segmented from "../components/ui/Segmented";
import { api } from "../api";
import { useWorkspace } from "../workspace";
import "../components/account/account.css";
import "../care/care.css";

const HorseEditor = lazy(() => import("../components/community/HorseEditor"));
const ShareHorseDialog = lazy(() => import("../components/community/ShareHorseDialog"));
const HorseShareSheet = lazy(() => import("../share/HorseShareSheet"));
const UpcomingCard = lazy(() => import("../nominations/UpcomingCard"));

const EMPTY_STATS: HorseStats = { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null };
const MY_HORSES_FILTER = "stayblz.myHorses.status";
const MY_HORSES_VIEW = "stayblz.myHorses.view";
const MY_HORSES_SORT = "stayblz.myHorses.sort";

type SortKey = "name" | "updated" | "earnings" | "age";
type ViewKey = "list" | "grid";

function readStored(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, next: string) {
  try {
    if (next) sessionStorage.setItem(key, next);
    else sessionStorage.removeItem(key);
  } catch {
    /* Storage blocked: the in-memory value still works for this visit. */
  }
}

function horseStats(stats: HorseStats | null | undefined): HorseStats {
  return stats ?? EMPTY_STATS;
}

function asHorseCard(horse: Horse | HorseDetail, previous?: Horse): Horse {
  const images = "images" in horse && Array.isArray(horse.images) ? horse.images : null;
  const card: Horse = {
    ...horse,
    stats: horseStats(horse.stats),
    imageCount: images ? images.length : horse.imageCount,
  };
  if (card.pendingChanges === undefined) card.pendingChanges = previous?.pendingChanges;
  return card;
}

function horseAge(horse: Horse): number | null {
  if (!horse.foaledYear) return null;
  return new Date().getFullYear() - horse.foaledYear;
}

function matchesQuery(horse: Horse, query: string) {
  if (!query) return true;
  const hay = `${horse.name} ${horse.sire} ${horse.dam}`.toLowerCase();
  return hay.includes(query);
}

const AUDIENCE: { value: Visibility; label: string; hint: string }[] = [
  { value: "members", label: "Everyone on Stayblz", hint: "Any signed-in member can see your horses." },
  { value: "followers", label: "Followers only", hint: "Only members who follow you." },
  { value: "private", label: "Only me", hint: "Your horses stay private." },
];

/** My horses: the member's own horse inventory, with search, filters and privacy. */
export default function MyHorses() {
  const flags = useFeatures();
  const { user } = useAuth();
  const { active, stables } = useWorkspace();
  const barn = active ?? stables[0] ?? null;
  const [params, setParams] = useSearchParams();
  const [caring, setCaring] = useState<{ horseId: string; name: string; breed: string; providerType: "trainer" | "vet" | "farrier"; access: "view" | "edit_records" | "edit_records_and_bill"; sire?: string; dam?: string; damSire?: string }[]>([]);
  const [horses, setHorses] = useState<Horse[] | null>(null);
  const [me, setMe] = useState<Person | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [filter, setFilter] = useState(() => readStored(MY_HORSES_FILTER));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(() => {
    const savedSort = readStored(MY_HORSES_SORT);
    return savedSort === "updated" || savedSort === "earnings" || savedSort === "age" ? savedSort : "name";
  });
  const [view, setView] = useState<ViewKey>(() => {
    const savedView = readStored(MY_HORSES_VIEW);
    if (savedView === "grid" || savedView === "list") return savedView;
    return typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches ? "list" : "grid";
  });
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set());
  const [sharing, setSharing] = useState<Horse | null>(null);
  const [feed, setFeed] = useState<Horse | null>(null);
  const editing = params.get("edit");
  const focusField = params.get("field") ?? undefined;
  const editTab = (params.get("tab") as "details" | "photos" | "records" | "owners" | null) ?? "details";
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    prefetchRouteData("/account/horses");
    try {
      const guessedId = user?.id ?? "";
      const horsesGuess = guessedId ? community.personHorses(guessedId) : null;
      if (horsesGuess) {
        void horsesGuess
          .then((r) => {
            if (seq !== loadSeq.current) return;
            const nextHorses = (Array.isArray(r.horses) ? r.horses : []).map((horse) => asHorseCard(horse));
            setHorses(nextHorses);
          })
          .catch(() => undefined);
      }
      const mine = await community.me();
      if (seq !== loadSeq.current) return;
      setMe(mine.person);
      setSettings(mine.settings);
      if (mine.person) {
        const horsesPromise =
          horsesGuess && mine.person.id === guessedId ? horsesGuess : community.personHorses(mine.person.id);
        const caringPromise = flags.ownershipStates
          ? care.caring().catch(() => ({ horses: [] }))
          : Promise.resolve({ horses: [] as typeof caring });
        const r = await horsesPromise;
        if (seq !== loadSeq.current) return;
        const nextHorses = (Array.isArray(r.horses) ? r.horses : []).map((horse) => asHorseCard(horse));
        setHorses(nextHorses);
        setError("");
        void caringPromise.then((granted) => {
          if (seq !== loadSeq.current) return;
          setCaring(Array.isArray(granted.horses) ? granted.horses : []);
        });
      } else {
        setHorses([]);
        setCaring([]);
        setError("");
      }
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setError(errorText(e, "Your horses couldn't be loaded."));
      setHorses((h) => h ?? []);
    }
  }, [flags.ownershipStates, user?.id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void import("../components/community/HorseEditor");
    void import("../components/community/ShareHorseDialog");
    void import("../share/HorseShareSheet");
  }, []);
  useEffect(() => {
    if (!barn?.id) {
      setLinkedIds(new Set());
      return;
    }
    const controller = new AbortController();
    api
      .get<unknown>("/api/inventory/my-horses", {
        signal: controller.signal,
        headers: { "X-Stayblz-Stable": barn.id },
        timeoutMs: 8000,
      })
      .then((body) => {
        if (controller.signal.aborted) return;
        const rows = body && typeof body === "object" && Array.isArray((body as { horses?: unknown[] }).horses)
          ? (body as { horses: { ownerHorseId?: string; id?: string; alreadyLinked?: boolean }[] }).horses
          : [];
        setLinkedIds(new Set(rows.filter((row) => row.alreadyLinked).map((row) => row.ownerHorseId || row.id || "").filter(Boolean)));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [barn?.id]);

  async function saveSettings(changes: Partial<Settings>) {
    if (!settings) return;
    const before = settings;
    setSettings({ ...settings, ...changes });
    setSaving(true);
    setSaved("");
    try {
      const r = await community.saveSettings(changes);
      setSettings(r.settings);
      setSaved("Saved");
      window.setTimeout(() => setSaved(""), 2000);
    } catch (e) {
      setSettings(before);
      setError(errorText(e, "Your settings couldn't be saved."));
    } finally {
      setSaving(false);
    }
  }

  const openEditor = (id: string | null, tab = "details") => setParams(id ? { edit: id, tab } : { edit: "new" });
  useEffect(() => {
    if (window.location.hash === "#invites") document.getElementById("invites")?.scrollIntoView({ block: "start" });
  }, [horses]);
  const closeEditor = useCallback(() => {
    setParams({});
    void load();
  }, [setParams, load]);
  const onChanged = useCallback((h: HorseDetail) => {
    setHorses((list) => {
      const card = asHorseCard(h, list?.find((x) => x.id === h.id));
      if (!list) return [card];
      return list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? card : x)) : [card, ...list];
    });
    void load();
  }, [load]);
  const onRemoved = useCallback((id: string) => {
    setHorses((list) => (list ?? []).filter((h) => h.id !== id));
    void load();
  }, [load]);

  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    const rows = (horses ?? []).filter((horse) => (!filter || horse.status === filter) && matchesQuery(horse, needle));
    const copy = [...rows];
    copy.sort((a, b) => {
      if (sort === "updated") return (b.updatedAt || "").localeCompare(a.updatedAt || "");
      if (sort === "earnings") return (horseStats(b.stats).earningsCents ?? 0) - (horseStats(a.stats).earningsCents ?? 0);
      if (sort === "age") return (horseAge(b) ?? -1) - (horseAge(a) ?? -1);
      return a.name.localeCompare(b.name);
    });
    return copy;
  }, [horses, filter, needle, sort]);
  useRestoreListScroll(horses !== null);
  const totals = (horses ?? []).reduce(
    (t, h) => {
      const stats = horseStats(h.stats);
      return { starts: t.starts + stats.starts, wins: t.wins + stats.wins, earnings: t.earnings + (stats.earningsCents ?? 0) };
    },
    { starts: 0, wins: 0, earnings: 0 },
  );
  const statuses = [...new Set((horses ?? []).map((h) => h.status))] as HorseStatus[];

  return (
    <div className="cm cm-my">
      <header className="cm-my-head">
        <div className="cm-my-head-row">
          <h1>My horses</h1>
          {horses && horses.length > 0 && (
            <button type="button" className="cm-btn cm-btn-primary cm-my-add" onClick={() => openEditor(null)}>
              <Icon.Plus /> Add a horse
            </button>
          )}
        </div>
        <p className="cm-muted">
          {horses
            ? `${horses.length} of your ${horses.length === 1 ? "horse" : "horses"}. Profiles, photos and race records, shared the way you choose.`
            : "Your horse inventory: profiles, photos and race records, shared the way you choose."}
        </p>
      </header>

      <section className="cm-summary gx-glass" aria-label="Horse totals">
        <dl className="cm-summary-stats gx-scroll-fade has-more">
          <div><dt>Horses</dt><dd>{horses?.length ?? "—"}</dd></div>
          <div><dt>Starts</dt><dd>{horses ? totals.starts : "—"}</dd></div>
          <div><dt>Wins</dt><dd>{horses ? totals.wins : "—"}</dd></div>
          <div><dt>Earnings</dt><dd>{horses ? money(totals.earnings, true) : "—"}</dd></div>
          <div><dt>Followers</dt><dd>{me?.followers ?? "—"}</dd></div>
        </dl>
      </section>

      {horses && horses.length > 0 && (
        <div className="cm-my-toolbar gx-glass">
          <label className="cm-my-search">
            <span className="cm-sr">Search your horses</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your horses"
              autoComplete="off"
            />
          </label>
          <div className="cm-my-chips gx-scroll-fade has-more" role="group" aria-label="Filter by status">
            <button type="button" className="cm-chip" aria-pressed={!filter} onClick={() => { setFilter(""); writeStored(MY_HORSES_FILTER, ""); }}>
              All
            </button>
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                className="cm-chip"
                aria-pressed={filter === status}
                onClick={() => { setFilter(status); writeStored(MY_HORSES_FILTER, status); }}
              >
                {STATUS_LABELS[status] || status}
              </button>
            ))}
          </div>
          <label className="cm-my-sort">
            <span>Sort</span>
            <select
              value={sort}
              onChange={(event) => {
                const next = event.target.value as SortKey;
                setSort(next);
                writeStored(MY_HORSES_SORT, next);
              }}
            >
              <option value="name">Name</option>
              <option value="updated">Recently updated</option>
              <option value="earnings">Earnings</option>
              <option value="age">Age</option>
            </select>
          </label>
          <Segmented
            label="Horse view"
            value={view}
            options={[
              { value: "list", label: "List" },
              { value: "grid", label: "Grid" },
            ]}
            onChange={(next) => {
              setView(next);
              writeStored(MY_HORSES_VIEW, next);
            }}
          />
        </div>
      )}

      {error && <p className="cm-error" role="alert">{error}</p>}

      <HorseInvites onAccepted={() => void load()} />

      {flags.ownershipStates && caring.length > 0 && (
        <section className="cm-card gx-glass care-caring" aria-labelledby="care-caring-title">
          <h2 id="care-caring-title">Horses I care for</h2>
          <ul className="care-caring-list">
            {caring.map((row) => (
              <li key={row.horseId}>
                <Link to={`/account/horses/${row.horseId}/care`}>
                  <span>
                    <strong>{row.name}</strong>
                    <HorsePedigreeLine horse={row} />
                    <small>{[displayBreed(row.breed), PROVIDER_LABEL[row.providerType], ACCESS_LABEL[row.access]].filter(Boolean).join(" · ")}</small>
                  </span>
                  <span className="care-caring-open">Open care</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="cm-my-layout">
        <section className="cm-my-main" aria-labelledby="cm-inventory-title">
          <header className="cm-section-head">
            <h2 id="cm-inventory-title">Your horses</h2>
            {horses && horses.length > 0 && (
              <p className="cm-muted">{shown.length === horses.length ? `${horses.length} horses` : `${shown.length} of ${horses.length}`}</p>
            )}
          </header>
          {horses === null ? (
            <Skeletons kind="card" count={3} />
          ) : !horses.length ? (
            <Empty icon={<Icon.Horse />} title="Add your first horse">
              <p>Give each horse its own profile with photos, pedigree, status and race history. You decide who sees them.</p>
              <p>Own a horse with someone? Add it once and invite them as a co-owner from its Owners tab.</p>
              <button type="button" className="cm-btn cm-btn-primary" onClick={() => openEditor(null)}><Icon.Plus /> Add a horse</button>
            </Empty>
          ) : shown.length === 0 ? (
            <Empty icon={<Icon.Horse />} title="No horses match">
              <p>Try another name, sire, dam, or status.</p>
            </Empty>
          ) : (
            <div
              className={view === "list" ? "cm-my-list" : "cm-grid"}
              onClickCapture={(event) => {
                const link = (event.target as HTMLElement | null)?.closest("a");
                if (!link) return;
                rememberListReturn();
              }}
            >
              {shown.map((h, index) => (
                <HorseCard
                  key={h.id}
                  horse={h}
                  showOwnerTools
                  layout={view === "list" ? "list" : "card"}
                  eagerPhoto={index < 8}
                  onEdit={() => openEditor(h.id, h.pendingChanges ? "owners" : "details")}
                  onShare={() => setSharing(h)}
                  careHref={flags.ownershipStates ? `/account/horses/${h.id}/care` : undefined}
                  footer={
                    barn ? (
                      <ShareBarnToggle
                        horseId={h.id}
                        horseName={h.name}
                        linked={linkedIds.has(h.id)}
                        onLinked={(id) => setLinkedIds((current) => new Set(current).add(id))}
                      />
                    ) : null
                  }
                />
              ))}
            </div>
          )}
        </section>

        <aside className="cm-my-side" aria-label="Privacy">
          <section className="cm-card gx-glass">
            <div className="cm-card-head">
              <h2>Privacy</h2>
              <span className="cm-saved" role="status">{saving ? "Saving…" : saved}</span>
            </div>
            <fieldset className="cm-radio-group" disabled={!settings}>
              <legend>Who can see your horses</legend>
              {AUDIENCE.map((a) => (
                <label key={a.value} className={settings?.inventoryVisibility === a.value ? "is-on" : undefined}>
                  <input
                    type="radio"
                    name="inventory"
                    checked={settings?.inventoryVisibility === a.value}
                    onChange={() => saveSettings({ inventoryVisibility: a.value })}
                  />
                  <span>
                    <strong>{a.label}</strong>
                    <small>{a.hint}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="cm-hint">Each horse can also have its own setting in its Details.</p>
            <label className="cm-switch">
              <input type="checkbox" checked={settings?.showEarnings ?? true} disabled={!settings} onChange={(e) => saveSettings({ showEarnings: e.target.checked })} />
              <span className="cm-switch-track" aria-hidden="true" />
              <span>
                <strong>Show my earnings</strong>
                <small>Totals on your profile, horses and shared results.</small>
              </span>
            </label>
            <label className="cm-switch">
              <input type="checkbox" checked={settings?.listed ?? true} disabled={!settings} onChange={(e) => saveSettings({ listed: e.target.checked })} />
              <span className="cm-switch-track" aria-hidden="true" />
              <span>
                <strong>List me in Members</strong>
                <small>People can find you in the Feeds members directory and the site search.</small>
              </span>
            </label>
            <HeadlineField value={settings?.headline ?? ""} disabled={!settings} onSave={(headline) => saveSettings({ headline })} />
          </section>
          <section className="cm-card gx-glass cm-my-virtual">
            <h2>Virtual Stayblz</h2>
            <p className="cm-muted">Track horses, save notes, and follow racing from one list.</p>
            <Link className="cm-btn" to="/my-racing">Open Virtual Stayblz &amp; notes</Link>
          </section>
        </aside>
      </div>

      <Suspense fallback={null}>
        <UpcomingCard />
      </Suspense>

      <OwnerHandoffs />

      {sharing && (
        <Suspense fallback={null}>
          <HorseShareSheet
            horse={previewFromHorse({
              name: sharing.name,
              breed: sharing.breed,
              sex: sharing.sex,
              foaledYear: sharing.foaledYear,
              color: sharing.color,
              sire: sharing.sire,
              dam: sharing.dam,
              trainer: sharing.trainer,
              coverImageId: sharing.coverImageId,
              communityHorseId: sharing.id,
              starts: sharing.stats.starts,
              wins: sharing.stats.wins,
              earningsCents: sharing.stats.earningsCents,
            })}
            onClose={() => setSharing(null)}
            onFeed={() => {
              setFeed(sharing);
              setSharing(null);
            }}
          />
        </Suspense>
      )}
      {feed && (
        <Suspense fallback={null}>
          <ShareHorseDialog
            horse={feed}
            inventoryVisibility={settings?.inventoryVisibility ?? "members"}
            onClose={() => setFeed(null)}
            onShared={(madeVisible) => {
              if (madeVisible) setHorses((list) => (list ?? []).map((x) => (x.id === feed.id ? { ...x, visibility: "members" } : x)));
            }}
          />
        </Suspense>
      )}

      {editing && (
        <Suspense fallback={null}>
          <HorseEditor
            key={editing}
            horseId={editing === "new" ? null : editing}
            startTab={editTab}
            focusField={focusField}
            onClose={closeEditor}
            onChanged={onChanged}
            onRemoved={onRemoved}
          />
        </Suspense>
      )}
    </div>
  );
}

function HeadlineField({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="cm-field">
      <span>Community headline</span>
      <input
        value={text}
        maxLength={120}
        disabled={disabled}
        placeholder="e.g. Owner & breeder · Ocala, FL"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== value && onSave(text.trim())}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      />
      <small className="cm-hint">Shown under your name in the Feed and Members.</small>
    </label>
  );
}
