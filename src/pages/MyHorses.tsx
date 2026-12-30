import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { rememberListReturn, useRestoreListScroll } from "../listReturn";
import AccountHeader from "./account/AccountNav";
import { previewFromHorse } from "../share/horseLinks";
import HorseInvites from "../components/community/HorseInvites";
import { HorseCard, Icon, Skeletons, Empty } from "../components/community/ui";
import { useAuth } from "../auth";
import { prefetchRouteData } from "../routeDataPrefetch";
import {
  community,
  errorText,
  money,
  type Horse,
  type HorseDetail,
  type HorseStats,
  type Person,
  type Settings,
  type Visibility,
} from "../components/community/api";
import { useFeatures } from "../features/flags";
import { displayBreed } from "../displayBreed";
import { care, PROVIDER_LABEL, ACCESS_LABEL } from "../care/api";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import OwnerHandoffs from "../handoff/OwnerHandoffs";
import { HorseBarnBadge } from "../barn-view/HorseBarnLink";
import ShareBarnToggle from "../horses/ShareBarnToggle";
import "../components/account/account.css";
import "../care/care.css";

const HorseEditor = lazy(() => import("../components/community/HorseEditor"));
const ShareHorseDialog = lazy(() => import("../components/community/ShareHorseDialog"));
const HorseShareSheet = lazy(() => import("../share/HorseShareSheet"));
const UpcomingCard = lazy(() => import("../nominations/UpcomingCard"));

const EMPTY_STATS: HorseStats = { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null };
const MY_HORSES_FILTER = "stayblz.myHorses.status";

function readHorseFilter(): string {
  try {
    return sessionStorage.getItem(MY_HORSES_FILTER) ?? "";
  } catch {
    return "";
  }
}

function writeHorseFilter(next: string) {
  try {
    if (next) sessionStorage.setItem(MY_HORSES_FILTER, next);
    else sessionStorage.removeItem(MY_HORSES_FILTER);
  } catch {
    /* Storage blocked: the in-memory filter still works for this visit. */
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
  // The profile and list both carry pendingChanges; keep the list's when the editor didn't send one.
  if (card.pendingChanges === undefined) card.pendingChanges = previous?.pendingChanges;
  return card;
}

const AUDIENCE: { value: Visibility; label: string; hint: string }[] = [
  { value: "members", label: "Everyone on Stayblz", hint: "Any signed-in member can see your horses." },
  { value: "followers", label: "Followers only", hint: "Only members who follow you." },
  { value: "private", label: "Only me", hint: "Your horses stay private." },
];

/** Account → My horses: the member's own horse inventory, with privacy settings. */
export default function MyHorses() {
  const flags = useFeatures();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [caring, setCaring] = useState<{ horseId: string; name: string; breed: string; providerType: "trainer" | "vet" | "farrier"; access: "view" | "edit_records" | "edit_records_and_bill"; sire?: string; dam?: string; damSire?: string }[]>([]);
  const [horses, setHorses] = useState<Horse[] | null>(null);
  const [me, setMe] = useState<Person | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [filter, setFilter] = useState(readHorseFilter);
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
  // Alerts link to /account/horses#invites: bring the invitations into view.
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

  const shown = (horses ?? []).filter((h) => !filter || h.status === filter);
  useRestoreListScroll(horses !== null);
  const totals = (horses ?? []).reduce(
    (t, h) => {
      const stats = horseStats(h.stats);
      return { starts: t.starts + stats.starts, wins: t.wins + stats.wins, earnings: t.earnings + (stats.earningsCents ?? 0) };
    },
    { starts: 0, wins: 0, earnings: 0 },
  );
  const statuses = [...new Set((horses ?? []).map((h) => h.status))];

  return (
    <div className="cm cm-my">
      <AccountHeader
        title="My horses"
        intro={
          horses
            ? `${horses.length} of your ${horses.length === 1 ? "horse" : "horses"}. Profiles, photos and race records, shared the way you choose.`
            : "Your horse inventory: profiles, photos and race records, shared the way you choose."
        }
      />
      <p className="cm-related">
        <Link to="/my-racing">Virtual Stayblz &amp; notes</Link>
      </p>

      <section className="cm-summary gx-glass">
        <dl className="cm-summary-stats">
          <div><dt>Horses</dt><dd>{horses?.length ?? "—"}</dd></div>
          <div><dt>Starts</dt><dd>{horses ? totals.starts : "—"}</dd></div>
          <div><dt>Wins</dt><dd>{horses ? totals.wins : "—"}</dd></div>
          <div><dt>Earnings</dt><dd>{horses ? money(totals.earnings, true) : "—"}</dd></div>
          <div><dt>Followers</dt><dd>{me?.followers ?? "—"}</dd></div>
        </dl>
        <div className="cm-summary-actions">
          {me && (
            <Link className="cm-btn" to={`/community/people/${me.id}`}>
              View public profile <Icon.Arrow />
            </Link>
          )}
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => openEditor(null)}>
            <Icon.Plus /> Add a horse
          </button>
        </div>
      </section>

      <Suspense fallback={null}>
        <UpcomingCard />
      </Suspense>

      {error && <p className="cm-error" role="alert">{error}</p>}

      <HorseInvites onAccepted={() => void load()} />

      <OwnerHandoffs />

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
            <h2 id="cm-inventory-title">Inventory</h2>
            {statuses.length > 1 && (
              <div className="cm-seg" role="group" aria-label="Filter by status">
                <button type="button" aria-pressed={!filter} onClick={() => { setFilter(""); writeHorseFilter(""); }}>All</button>
                {statuses.map((s) => (
                  <button key={s} type="button" aria-pressed={filter === s} onClick={() => { setFilter(s); writeHorseFilter(s); }}>
                    {s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase())}
                  </button>
                ))}
              </div>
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
          ) : (
            <div
              className="cm-grid"
              onClickCapture={(event) => {
                const link = (event.target as HTMLElement | null)?.closest("a");
                if (!link) return;
                rememberListReturn();
              }}
            >
              {shown.map((h, index) => (
                <div key={h.id} className="bv-horse-card-wrap">
                  <HorseCard
                    horse={h}
                    showOwnerTools
                    eagerPhoto={index < 6}
                    onEdit={() => openEditor(h.id, h.pendingChanges ? "owners" : "details")}
                    onShare={() => setSharing(h)}
                    careHref={flags.ownershipStates ? `/account/horses/${h.id}/care` : undefined}
                  />
                  {flags.barnView ? <HorseBarnBadge horseId={h.id} horseName={h.name} /> : null}
                  <ShareBarnToggle horseId={h.id} horseName={h.name} />
                </div>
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
        </aside>
      </div>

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
