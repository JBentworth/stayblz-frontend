import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import TvPlayer from "../components/tv/TvPlayer";
import TvPassOffer from "../components/billing/TvPassOffer";
import VolumeControl, { withPlayerApi } from "../components/tv/VolumeControl";
import { TV_NAME } from "../components/tv/brand";
import {
  formatDuration,
  normalize,
  ordinal,
  useReplays,
  winnerOf,
  type Replay,
} from "../components/tv/replays";
import {
  BREEDS,
  broadcastDate,
  isVideoId,
  replayEmbedUrl,
  thumbnailUrl,
  useYouTubeReplays,
  videoLength,
  viewCount,
  watchUrl,
  type YouTubeChannel,
  type YouTubeVideo,
} from "../components/tv/youtube";
import "../components/overview/overview.css";
import "../components/tv/tv.css";
import "../components/tv/tv-glass.css";
import { fmt, fmtDate, fmtDay } from "../appTime";
import { WorkoutShelf } from "../components/tv/WorkoutRows";
import { AlertBell, AlertHost } from "../tv/tvAlerts";
import { useFeatures } from "../features/flags";
import { RaceSheet, useVideoRaces } from "../components/tv/RaceSheet";

/** A track that is live on its YouTube channel right now. */
type LiveTrack = {
  channelId: string;
  channelName: string;
  track: string | null;
  videoId?: string;
  title: string;
  startedAt: string | null;
  viewers: number | null;
};

/** `runners` is optional: when the server lists the horses in the live race, search can find them. */
type TvStatus = {
  state: "live" | "upcoming" | "off_air";
  title: string | null;
  startsAt: string | null;
  runners?: string[];
  /** Paid access (Stayblz Billing) to the featured broadcast: false when it needs the TV Pass and you don't have it. */
  access?: { allowed: boolean; reason: string; plan: string };
  /** Our own featured broadcast is on air (the only thing behind the TV Pass). */
  featured?: boolean;
  /** Tracks live on YouTube, latest start first. Free to watch. */
  live?: LiveTrack[];
  /** The next scheduled track stream. */
  upcoming?: { channelId: string; channelName: string; title: string; startsAt: string } | null;
  /** The most recent finished track broadcast. */
  latest?: { channelId: string; channelName: string; videoId: string; title: string; endedAt: string } | null;
};

/** What can play under Live: the featured broadcast and each live track. */
type LiveSource = { id: string; name: string; title: string; track: string | null; viewers: number | null; videoId?: string; startedAt?: string | null };
const FEATURED = "featured";
const TV_TABS = ["live", "replays", "workouts", "sales", "shows"] as const;
type TvTab = (typeof TV_TABS)[number];
const TAB_KEY = "stayblz.tv-tab";

function parseTab(value: string | null): TvTab | null {
  return TV_TABS.includes(value as TvTab) ? value as TvTab : null;
}

function liveHeading(source: { track?: string | null; name?: string | null; title?: string | null }) {
  const place = (source.track || source.name || "").trim();
  const title = (source.title ?? "").trim();
  const match = title.match(/race\s*#?\s*(\d+)/i);
  if (place && match) return `${place} · Race ${match[1]}`;
  if (match) return `Race ${match[1]}`;
  return title;
}

function different(value: string | null | undefined, other: string | null | undefined) {
  const text = (value ?? "").trim();
  if (!text || text.toLowerCase() === (other ?? "").trim().toLowerCase()) return "";
  return text;
}

/** How often the page re-checks what's on, so it switches to live (or back) without a reload. */
const REFRESH_MS = 60_000;
/** Broadcast cards shown at first, and added per "Show more". */
const PAGE = 24;
const watchers = (n: number | null) => (n === null ? null : `${new Intl.NumberFormat(undefined, { notation: n >= 10_000 ? "compact" : "standard" }).format(n)} watching`);

const startTime = (iso: string) =>
  fmt(iso, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const raceDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? fmtDay(iso) : fmtDate(iso));

/* ---------- Icons ---------- */
const I = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;
const SearchIcon = () => (<svg {...I}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>);
const CloseIcon = () => (<svg {...I} width={14} height={14}><path d="M18 6 6 18M6 6l12 12" /></svg>);
const PlayIcon = () => (<svg {...I} fill="currentColor" stroke="none"><path d="M8 5.5v13l11-6.5z" /></svg>);
const ReplayIcon = () => (<svg {...I}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>);
const LiveIcon = () => (<svg {...I}><circle cx="12" cy="12" r="2" /><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2" /></svg>);
const SparkIcon = () => (<svg {...I} width={14} height={14}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" /></svg>);
const TrophyIcon = () => (<svg {...I} width={14} height={14}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></svg>);

function TvIcon() {
  return (
    <svg className="tvg-icon" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="6" width="19" height="13" rx="2" />
      <path d="M8 2.5l4 3.5 4-3.5" />
      <path d="M10.2 10.2v5.6l4.6-2.8z" />
    </svg>
  );
}

/** Ticks every second while `on`, for the countdown to the next broadcast. */
function useClock(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}

function Countdown({ to, now }: { to: string; now: number }) {
  const ms = Math.max(0, new Date(to).getTime() - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const parts = [
    ...(d ? [[d, "days"] as const] : []),
    [h, "hrs"] as const,
    [m, "min"] as const,
    [s, "sec"] as const,
  ];
  return (
    <div className="tvg-countdown" role="timer" aria-label={`Starts in ${d ? `${d} days ` : ""}${h} hours ${m} minutes`}>
      {parts.map(([v, label], i) => (
        <span key={label} className="tvg-count-cell">
          <strong>{String(v).padStart(2, "0")}</strong>
          <small>{label}</small>
          {i < parts.length - 1 && <i aria-hidden="true">:</i>}
        </span>
      ))}
    </div>
  );
}

/**
 * Live race telecasts plus replays. What's on comes from GET /api/tv/status: every track live on its
 * YouTube channel (free), and the featured broadcast (behind the TV Pass) when it is on. `?live=<id>`
 * picks which one plays; the player asks for the stream separately.
 * Past YouTube broadcasts (GET /api/tv/youtube, see youtube.ts) play in the main screen instead of
 * the live feed, marked "Replay", with a button back to live. `?watch=<video id>` keeps that in the address.
 * Race replays with results (GET /api/tv/replays, see replays.ts) show only once the server has them.
 */
export default function StayblzTV() {
  const flags = useFeatures();
  const replayState = useReplays();
  const [status, setStatus] = useState<TvStatus | null>(null);
  const [error, setError] = useState("");
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const next = await api.get<TvStatus>("/api/tv/status");
      if (mine !== generation.current) return;
      setStatus(next);
      setError("");
    } catch (e) {
      if (mine !== generation.current) return;
      // Keep showing the last known state on a background refresh; only an empty page shows the error.
      setError(e instanceof ApiError ? e.message : "STAYBLZ TV couldn't be reached.");
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      generation.current++;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const live = status?.state === "live";
  const locked = !!status?.access && !status.access.allowed;
  const upcoming = status?.state === "upcoming" && !!status.startsAt;
  const badge = live ? "Live" : status?.state === "upcoming" ? "Coming up" : status ? "Off air" : null;
  const now = useClock(upcoming);

  /* ---------- Replays, search & filters (kept in the address) ---------- */
  const replays: Replay[] = flags.raceBroadcastLinks ? replayState.replays : [];
  const replaysLoading = flags.raceBroadcastLinks && replayState.loading;
  const replaysError = flags.raceBroadcastLinks ? replayState.error : "";
  const [params, setParams] = useSearchParams();
  const urlHorse = (params.get("horse") ?? "").slice(0, 60);
  const [horse, setHorse] = useState(urlHorse);
  useEffect(() => setHorse((typed) => (typed.trim() === urlHorse ? typed : urlHorse)), [urlHorse]);
  useEffect(() => {
    if (horse.trim() === urlHorse) return;
    const t = window.setTimeout(() => setParam({ horse: horse.trim() }), 250);
    return () => window.clearTimeout(t);
  }, [horse]);
  const track = params.get("track") ?? "";
  const surface = params.get("surface") ?? "";
  /** Result replays come from GET /api/tv/replays. YouTube channels stay available as All channels. */
  const yt = params.get("yt") || (replays.length ? "" : "all");
  /** Broadcast type filter (?type=): "all" or a video kind. */
  const typeParam = params.get("type");
  const watchId = params.get("watch") ?? "";
  const startSec = Math.max(0, Number(params.get("t")) || 0);
  function setParam(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k));
    setParams(next, { replace: true });
  }
  const asked = parseTab(params.get("tab"));
  const somethingLive = status?.state === "live" || (status?.live?.length ?? 0) > 0;
  const tab: TvTab = asked
    ?? (params.get("watch") || params.get("yt") ? "replays" : null)
    ?? (status == null || somethingLive ? "live" : parseTab(localStorage.getItem(TAB_KEY)) ?? "live");
  function chooseTab(next: TvTab) {
    localStorage.setItem(TAB_KEY, next);
    setParam({ tab: next });
  }
  useEffect(() => {
    if (window.innerWidth > 700) return;
    const selected = document.querySelector<HTMLElement>(".tvg-tabs button[aria-selected='true']");
    const row = selected?.parentElement;
    if (!selected || !row) return;
    const left = selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left) });
  }, [tab]);

  const q = normalize(urlHorse);
  const tracks = useMemo(() => [...new Set(replays.map((r) => r.track))].sort(), [replays]);
  const sorted = useMemo(
    () => [...replays].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [replays],
  );
  const shown = sorted.filter(
    (r) =>
      (!track || r.track === track) &&
      (!surface || r.surface === surface) &&
      (!q || r.runners.some((x) => normalize(x.horse).includes(q))),
  );

  /** Every horse that matches the search, with each race it ran in (newest first). */
  const finder = useMemo(() => {
    if (!q) return [];
    const map = new Map<string, { name: string; races: { replay: Replay; pos: number | null }[]; live: boolean }>();
    for (const r of sorted)
      for (const x of r.runners)
        if (normalize(x.horse).includes(q)) {
          const key = normalize(x.horse);
          const entry = map.get(key) ?? { name: x.horse, races: [], live: false };
          entry.races.push({ replay: r, pos: x.pos });
          map.set(key, entry);
        }
    for (const name of status?.runners ?? [])
      if (normalize(name).includes(q)) {
        const key = normalize(name);
        const entry = map.get(key) ?? { name, races: [], live: false };
        entry.live = live || status?.state === "upcoming";
        map.set(key, entry);
      }
    return [...map.values()].sort((a, b) => Number(b.live) - Number(a.live) || b.races.length - a.races.length);
  }, [q, sorted, status, live]);

  const [open, setOpen] = useState<Replay | null>(null);
  const latest = sorted[0];

  /* ---------- YouTube broadcasts ---------- */
  const youtube = useYouTubeReplays();
  const channelName = (id: string) => youtube.channels.find((c) => c.id === id)?.name ?? "YouTube";
  // All channels together lead with race cards (single-race clips would bury them); one channel shows everything.
  const typeValue = typeParam ?? (yt === "all" && youtube.videos.some((v) => v.kind === "card") ? "card" : "all");
  const kind = typeValue === "all" ? "" : typeValue;
  const ytShown = youtube.videos.filter(
    (v) =>
      (yt === "all" || v.channelId === yt) &&
      (!kind || v.kind === kind) &&
      (!q || normalize(`${v.title} ${v.description}`).includes(q)),
  );
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [yt, kind, q]);
  const liveIds = new Set((status?.live ?? []).map((l) => l.channelId));
  /** The Channel menu: channels grouped by breed, A–Z. */
  const groups = useMemo(() => {
    const byBreed = new Map<string, YouTubeChannel[]>();
    for (const c of youtube.channels) {
      const key = c.breed ?? "Other channels";
      byBreed.set(key, [...(byBreed.get(key) ?? []), c]);
    }
    return [...BREEDS, "Other channels"]
      .filter((k) => byBreed.has(k))
      .map((label) => ({ label, channels: byBreed.get(label)!.sort((a, b) => a.name.localeCompare(b.name)) }));
  }, [youtube.channels]);

  /* ---------- Live: the featured broadcast and every track live on YouTube ---------- */
  // A server without track detection sends no `featured`/`live`: then "live" means the featured broadcast.
  const featuredOn = status?.featured ?? (live && !status?.live?.length);
  const sources: LiveSource[] = [
    ...(status && featuredOn ? [{ id: FEATURED, name: TV_NAME, title: status.title ?? "Live broadcast", track: null, viewers: null }] : []),
    ...(status?.live ?? []).map((l) => ({ id: l.channelId, name: l.channelName, title: l.title, track: l.track, viewers: l.viewers, videoId: l.videoId, startedAt: l.startedAt })),
  ];
  // The server lists tracks latest start first, so by default the newest live stream plays.
  const current = sources.find((x) => x.id === params.get("live")) ?? sources[0] ?? null;
  const tracksLive = sources.filter((x) => x.id !== FEATURED);
  /** Plays a live track in the screen (runs on click, after screenRef is set). */
  function playLive(id: string) {
    setParam({ live: id, watch: "" });
    screenRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  /** Only the featured broadcast is behind the TV Pass; tracks' YouTube streams are free. */
  const passNeeded = locked && current?.id === FEATURED;

  // When a track goes live or a broadcast ends, fetch the broadcast list again so it shows as a replay.
  const liveKey = status ? `${[...liveIds].join(",")}|${status.latest?.videoId ?? ""}` : null;
  const lastLiveKey = useRef<string | null>(null);
  const reloadYouTube = youtube.reload;
  useEffect(() => {
    if (liveKey === null) return;
    if (lastLiveKey.current !== null && lastLiveKey.current !== liveKey) reloadYouTube();
    lastLiveKey.current = liveKey;
  }, [liveKey, reloadYouTube]);
  const watching = isVideoId(watchId) ? youtube.videos.find((v) => v.id === watchId) ?? null : null;
  const videoRaces = useVideoRaces(watching?.id ?? "", flags.raceBroadcastLinks && !!watching);
  const screenRef = useRef<HTMLElement>(null);
  /** Pushes a history entry, so the browser's Back button also returns to live. */
  function watch(id: string) {
    const next = new URLSearchParams(params);
    if (id) next.set("watch", id);
    else next.delete("watch");
    setParams(next);
    if (id) screenRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const backLabel = live ? "Back to live" : "Close replay";

  return (
    <div className="tvg">
      <AlertHost />
      {/* ---------- Header ---------- */}
      <header className="tvg-hero gx-glass">
        <div className="tvg-hero-main">
          <span className="tvg-kicker">
            <span className="tvg-pulse" aria-hidden="true" /> Live race telecast
          </span>
          <h1>
            {TV_NAME}
            <span>.</span>
          </h1>
          <p>Watch races live from the track, catch up on replays, and find any horse's races.</p>
        </div>
        <form
          className="tvg-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParam({ horse: horse.trim() });
            document.getElementById("tvg-finder")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          <SearchIcon />
          <input
            type="search"
            value={horse}
            maxLength={60}
            placeholder="Find a horse, track or sale"
            aria-label="Search for a horse in live races and replays"
            onChange={(e) => setHorse(e.target.value)}
            enterKeyHint="search"
          />
          {horse && (
            <button type="button" className="tvg-icon-btn" aria-label="Clear search" onClick={() => { setHorse(""); setParam({ horse: "" }); }}>
              <CloseIcon />
            </button>
          )}
          <button type="submit" className="tvg-btn tvg-btn-primary">Search</button>
        </form>
      </header>

      {/* ---------- Stage: player + side panel ---------- */}
      <div className="tvg-stage">
        <section
          ref={screenRef}
          className={`tvg-screen${watching ? " is-replay has-bar" : live ? " is-live has-bar" : " is-billboard"}`}
          aria-label={`${TV_NAME} player`}
        >
          <span className="tvg-scan" aria-hidden="true" />
          {watching || live ? (
            // A strip above the video, not on it: YouTube's player keeps its own controls at the
            // top corners (unmute top left, volume/captions/settings top right).
            <div className="tvg-screen-bar">
              {watching ? (
                <span className="tvg-onscreen is-replay">
                  <ReplayIcon />
                  Replay
                </span>
              ) : (
                <span className="tvg-onscreen is-live">
                  <span className="tvg-dot" aria-hidden="true" />
                  Live
                </span>
              )}
                <span className="tvg-bar-title">
                {watching ? (jumpedTitle(watching.heading, params.get("race"), params.get("approx") === "1") || `${watching.heading} · ${broadcastDate(watching)}`) : current ? (liveHeading(current) || status?.title || "") : status?.title ?? ""}
              </span>
              {watching && (
                <RaceSheet
                  races={videoRaces}
                  onJump={(race) => setParam({
                    watch: watching.id,
                    t: race.startSec ? String(race.startSec) : "",
                    race: String(race.number),
                    approx: race.label === "Approx" || race.confidence === "medium" ? "1" : "",
                  })}
                />
              )}
              {(watching || (current && !passNeeded)) && <VolumeControl key={watching?.id ?? current?.id} screen={screenRef} />}
              {watching && (
                <button type="button" className="tvg-icon-btn tvg-back-live" aria-label={backLabel} onClick={() => watch("")}>
                  <CloseIcon />
                </button>
              )}
            </div>
          ) : (
            badge && (
              <span className={`tvg-onscreen is-${status?.state ?? "off_air"}`}>
                <span className="tvg-dot" aria-hidden="true" />
                {badge}
              </span>
            )
          )}
          {watching ? (
              <div className="tvg-player">
                <iframe
                  key={`${watching.id}-${startSec}`}
                  className="tv-video tv-embed"
                  src={withPlayerApi(replayEmbedUrl(watching.id, startSec))}
                  title={`Replay: ${watching.heading}, ${broadcastDate(watching)}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  // The site sends no referrer; YouTube's player refuses to start without one.
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
          ) : live && current && !passNeeded ? (
            <div className="tvg-player">
              <TvPlayer key={current.id} channel={current.id === FEATURED ? undefined : current.id} onOffAir={load} />
              <LivePoster title={current.title} track={current.track || current.name} />
            </div>
          ) : (
            <div className="tvg-screen-inner">
              {status?.latest?.videoId && isVideoId(status.latest.videoId) && (
                <iframe
                  className="tvg-preview"
                  title="Muted preview"
                  src={`https://www.youtube-nocookie.com/embed/${status.latest.videoId}?autoplay=1&mute=1&playsinline=1&rel=0`}
                  allow="autoplay; encrypted-media"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              )}
              {!status && !error && (
                <p role="status" className="tvg-checking">
                  <span className="tvg-spinner" aria-hidden="true" /> Checking what's on…
                </p>
              )}
              {!status && error && (
                <>
                  <h2>Couldn't load {TV_NAME}</h2>
                  <p role="alert">{error}</p>
                  <button type="button" className="tvg-btn" onClick={load}>
                    Try again
                  </button>
                </>
              )}
              {status && passNeeded && (
                <TvPassOffer heading={`Live now${status.title ? `: ${status.title}` : ""}`} onUnlocked={load} />
              )}
              {status && !passNeeded && (
                <>
                  <TvIcon />
                  {upcoming ? (
                    <>
                      <span className="tvg-label">Next broadcast</span>
                      <h2>{status.title ?? "Next broadcast"}</h2>
                      <Countdown to={status.startsAt!} now={now} />
                      <p>
                        Starts <time dateTime={status.startsAt!}>{startTime(status.startsAt!)}</time>. This screen
                        switches to the live race when it begins.
                      </p>
                      <AlertBell kind="track" targetId={status.upcoming?.channelId || status.title || "next"} label={status.upcoming?.channelName || status.title || "the next track"}>
                        Alert me when {status.upcoming?.channelName || status.title || "the next track"} goes live
                      </AlertBell>
                    </>
                  ) : (
                    <>
                      <h2>No live broadcast right now</h2>
                      <p>When a track goes live on YouTube, its races play here. This screen checks every minute.</p>
                      <AlertBell kind="any" targetId="any" label="anything">Alert me when anything goes live</AlertBell>
                      {status.latest ? (
                        <>
                          <button type="button" className="tvg-btn tvg-btn-primary" onClick={() => watch(status.latest!.videoId)}>
                            <ReplayIcon /> Watch the latest broadcast
                          </button>
                          <p className="tvg-latest-note">
                            {status.latest.channelName} · ended <time dateTime={status.latest.endedAt}>{startTime(status.latest.endedAt)}</time>
                          </p>
                        </>
                      ) : (
                        latest && (
                          <button type="button" className="tvg-btn tvg-btn-primary" onClick={() => setOpen(latest)}>
                            <ReplayIcon /> Watch the latest replay
                          </button>
                        )
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </section>

        <aside className={`tvg-side gx-glass${watching || live || upcoming ? "" : " is-quiet"}`} aria-label={watching ? "Now playing" : "On air"}>
          {watching ? (
            <WatchingPanel
              video={watching}
              channel={channelName(watching.channelId)}
              startSec={startSec}
              jumped={jumpedTitle(watching.heading, params.get("race"), params.get("approx") === "1")}
            />
          ) : (
          <>
          {(live || upcoming) && (
          <>
          <div className="tvg-side-head">
            <span className="tvg-label">{live ? (current?.track || current?.name || "On air") : "Up next"}</span>
          </div>
          <h2 className="tvg-now">
            {live && current ? (liveHeading(current) || current.title) : status?.title ?? "Next broadcast"}
          </h2>
          </>
          )}
          {live && current && current.id !== FEATURED && (
            <p className="tvg-side-time">
              {current.track ?? current.name}
              {current.viewers !== null && <> · {watchers(current.viewers)}</>}
            </p>
          )}
          {upcoming && status?.startsAt && (
            <p className="tvg-side-time">
              <time dateTime={status.startsAt}>{startTime(status.startsAt)}</time>
              {status.upcoming?.startsAt === status.startsAt && <> · {status.upcoming.channelName}</>}
            </p>
          )}
          {sources.length > 1 && (
            <>
              <span className="tvg-label">Live now ({sources.length})</span>
              <ul className="tvg-live-list" aria-label="Tracks live now">
                {sources.map((x) => (
                  <li key={x.id}>
                    <button type="button" aria-pressed={x.id === current?.id} onClick={() => setParam({ live: x.id, watch: "" })}>
                      <span className="tvg-dot" aria-hidden="true" />
                      <span className="tvg-live-text">
                        <strong>{x.name}</strong>
                        <small>{different(x.track, x.name) || different(x.title, x.name)}</small>
                      </span>
                      {x.viewers !== null && <small className="tvg-live-viewers">{watchers(x.viewers)}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {status?.runners?.length ? (
            <>
              <span className="tvg-label">Horses in this race</span>
              <ol className="tvg-runners">
                {status.runners.map((name, i) => {
                  const hit = !!q && normalize(name).includes(q);
                  return (
                    <li key={name} className={hit ? "is-hit" : undefined}>
                      <span className="tvg-post">{i + 1}</span>
                      <button type="button" onClick={() => { setHorse(name); setParam({ horse: name }); }}>
                        {name}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            sources.length <= 1 && (live || upcoming) && (
              <p className="tvg-side-note">
                {live && current && current.id !== FEATURED
                  ? `Streaming live from ${current.name}'s YouTube channel. Free for every member.`
                  : "The field for this race will appear here when it's published."}
              </p>
            )
          )}
          <div className="tvg-side-foot">
            <p>Follow Updates for news about {TV_NAME}.</p>
            <Link className="tvg-btn" to="/updates">
              See Updates
            </Link>
          </div>
          </>
          )}
        </aside>
      </div>

      <div className="tvg-tabs gx-glass" role="tablist" aria-label="What to watch">
        {TV_TABS.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => chooseTab(id)}>
            {id === "live" ? "Live" : id === "replays" ? "Replays" : id === "workouts" ? "Workouts" : id === "sales" ? "Sales" : "Shows"}
          </button>
        ))}
      </div>

      {/* ---------- Horse finder ---------- */}
      {q && (
        <section id="tvg-finder" className="tvg-finder gx-glass" aria-labelledby="tvg-finder-title" aria-live="polite">
          <header className="tvg-section-head">
            <span className="tvg-num" aria-hidden="true"><SearchIcon /></span>
            <div>
              <h2 id="tvg-finder-title">Horse finder</h2>
              <p>
                {finder.length
                  ? `${finder.length} ${finder.length === 1 ? "horse matches" : "horses match"} “${urlHorse}”`
                  : `No horse named “${urlHorse}” is in a live race or replay.`}
              </p>
            </div>
          </header>
          {finder.length > 0 && (
            <ul className="tvg-finder-list">
              {finder.map((h) => {
                const wins = h.races.filter((r) => r.pos === 1).length;
                return (
                  <li key={h.name} className="tvg-horse">
                    <div className="tvg-horse-head">
                      <span className="tvg-horse-avatar" aria-hidden="true">{h.name.charAt(0)}</span>
                      <div>
                        <h3>{h.name}</h3>
                        <p>
                          {h.races.length} {h.races.length === 1 ? "replay" : "replays"} · {wins} {wins === 1 ? "win" : "wins"}
                        </p>
                      </div>
                      {h.live && <span className="tvg-chip is-live">{live ? "Racing now" : "In the next race"}</span>}
                    </div>
                    {h.races.length > 0 && (
                      <ul className="tvg-appearances">
                        {h.races.map(({ replay, pos }) => (
                          <li key={replay.id}>
                            <span className={`tvg-pos${pos === 1 ? " is-win" : pos && pos <= 3 ? " is-place" : ""}`}>
                              {pos ? ordinal(pos) : "—"}
                            </span>
                            <span className="tvg-app-text">
                              <strong>{replay.title}</strong>
                              <small>
                                {replay.track} · R{replay.raceNumber} · {raceDate(replay.date)}
                              </small>
                            </span>
                            <button type="button" className="tvg-btn tvg-btn-sm" onClick={() => setOpen(replay)}>
                              <PlayIcon /> Replay
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ---------- Live now: every track streaming on YouTube ---------- */}
      {tab === "live" && tracksLive.length > 0 && (
        <section className="tvg-replays tvg-live-now gx-glass" aria-labelledby="tvg-live-title">
          <header className="tvg-section-head">
            <span className="tvg-num" aria-hidden="true"><LiveIcon /></span>
            <div>
              <h2 id="tvg-live-title">Live now</h2>
              <p>
                {tracksLive.length === 1 ? "1 track is" : `${tracksLive.length} tracks are`} racing live on YouTube. Pick one to watch it in the screen above.
              </p>
            </div>
          </header>
          <ul className="tvg-grid">
            {tracksLive.map((x) => {
              const on = !watching && current?.id === x.id;
              const heading = liveHeading(x) || "Live race";
              const place = (x.track || x.name || "").trim();
              const headPlace = heading.split(" · ")[0].trim().toLowerCase();
              const trackName = place.toLowerCase();
              const eyebrow = place && !heading.toLowerCase().startsWith(trackName) && !trackName.startsWith(headPlace) ? place : "";
              return (
                <li key={x.id}>
                  <article className={`tvg-card${on ? " is-playing" : ""}`}>
                    <button type="button" className="tvg-thumb" onClick={() => playLive(x.id)} aria-label={`Watch live: ${x.name}`} aria-current={on || undefined}>
                      <span className="tvg-brand-poster">
                        {eyebrow ? <small>{eyebrow}</small> : null}
                        <strong>{heading}</strong>
                        <b>STAYBLZ.</b>
                      </span>
                      <span className="tvg-play" aria-hidden="true"><PlayIcon /></span>
                      <span className="tvg-thumb-top" aria-hidden="true">
                        <span className="tvg-chip">{heading}</span>
                      </span>
                      {on && <span className="tvg-duration is-playing" aria-hidden="true">Now playing</span>}
                    </button>
                    <div className="tvg-card-body">
                      <div className="tvg-card-title">
                        <h3>{heading}</h3>
                      </div>
                      <p className="tvg-meta">
                        {[
                          different(x.track, x.name),
                          x.startedAt ? startTime(x.startedAt) : "",
                          x.viewers !== null ? watchers(x.viewers) : "",
                        ].filter(Boolean).join(" · ")}
                      </p>
                      <AlertBell kind="track" targetId={x.id} label={x.name}>Alert me</AlertBell>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === "live" && !(status?.upcoming?.startsAt || (status?.state === "upcoming" && status.startsAt)) && (
        <section className="tvg-replays gx-glass" aria-labelledby="tvg-none-title">
          <article className="tvg-card tvg-soon-card">
            <h2 id="tvg-none-title">Nothing scheduled</h2>
            <p className="tvg-meta">No track has a start time yet.</p>
            <button type="button" className="tvg-btn" onClick={() => chooseTab("replays")}>See replays</button>
          </article>
        </section>
      )}

      {tab === "live" && !!(status?.upcoming?.startsAt || (status?.state === "upcoming" && status.startsAt)) && (
        <section className="tvg-replays gx-glass" aria-labelledby="tvg-soon-title">
          <header className="tvg-section-head">
            <div>
              <p className="tvg-label">Up next</p>
              <h2 id="tvg-soon-title">Starting soon</h2>
            </div>
          </header>
          <article className="tvg-card tvg-soon-card">
            <h3>{status?.upcoming?.title || status?.title || "Next broadcast"}</h3>
            <p className="tvg-meta">
              {status?.upcoming?.channelName}
              {status?.startsAt && <> · <time dateTime={status.startsAt}>{startTime(status.startsAt)}</time></>}
            </p>
            <AlertBell kind="track" targetId={status?.upcoming?.channelId || "next"} label={status?.upcoming?.channelName || "the next track"}>
              Alert me when {status?.upcoming?.channelName || "the next track"} goes live
            </AlertBell>
          </article>
        </section>
      )}

      {tab === "live" && youtube.channels.length > 0 && (
        <section className="tvg-shelf" aria-labelledby="tvg-tracks-title">
          <h2 id="tvg-tracks-title">Top tracks</h2>
          <div className={`tvg-shelf-row${youtube.channels.length === 1 ? " is-lone" : ""}`}>
            {youtube.channels.slice(0, 8).map((channel) => (
              <div key={channel.id} className="tvg-shelf-card">
                <button type="button" className="tvg-track-tile" onClick={() => { localStorage.setItem(TAB_KEY, "replays"); setParam({ yt: channel.id, tab: "replays" }); }}>
                  <span className="wk-brand" style={{ background: "linear-gradient(165deg, #f7fffb, #d7f3e6 60%, #e7eef8)", color: "#14332c" }}>
                    <small>{channel.breed || "Track"}</small>
                    <strong>{channel.name}</strong>
                    <b>STAYBLZ.</b>
                  </span>
                  <AlertBell quiet={youtube.channels.length !== 1} kind="track" targetId={channel.id} label={channel.name}>Alert me</AlertBell>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Replays ---------- */}
      {(tab === "replays" || tab === "live") && (
      <section className="tvg-replays gx-glass" aria-labelledby="tvg-replays-title">
        <header className="tvg-section-head">
          <span className="tvg-num" aria-hidden="true"><ReplayIcon /></span>
          <div>
            <h2 id="tvg-replays-title">Replays</h2>
            <p>
              {yt
                ? `Race cards and replays from ${yt === "all" ? "the tracks' own YouTube channels" : channelName(yt)}. They play in the ${TV_NAME} screen above.`
                : "Recent races with full results and video."}
            </p>
          </div>
          {yt && <span className="tvg-chip is-yt">YouTube</span>}
        </header>

        <div className="tvg-toolbar">
          <div className="tvg-filters">
            <ChannelPicker
              value={yt}
              label={yt === "all" ? "All channels" : channelName(yt)}
              groups={groups}
              liveIds={liveIds}
              onChange={(id) => setParam({ yt: id, surface: "", track: "", type: "" })}
            />
            {yt && (
              <div className="tvg-seg" role="group" aria-label="Show">
                {([
                  ["all", "Everything"],
                  ["card", "Race cards"],
                  ["race", "Single races"],
                  ["preview", "Preview shows"],
                  ["video", "Other videos"],
                ] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={typeValue === id} onClick={() => setParam({ type: id })}>{label}</button>
                ))}
              </div>
            )}
          </div>
          {!yt && (
            <>
              <div className="tvg-seg" role="group" aria-label="Surface">
                {["", "Dirt", "Turf", "Synthetic"].map((s) => (
                  <button type="button" key={s || "all"} aria-pressed={surface === s} onClick={() => setParam({ surface: s })}>
                    {s || "All surfaces"}
                  </button>
                ))}
              </div>
              <label className="tvg-select">
                <span>Track</span>
                <select value={track} onChange={(e) => setParam({ track: e.target.value })}>
                  <option value="">All tracks</option>
                  {tracks.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>

        {yt ? (
          youtube.loading && !youtube.videos.length ? (
            <ul className="tvg-grid" aria-hidden="true">
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="tvg-card tvg-skeleton">
                  <span className="tvg-sk tvg-sk-thumb" />
                  <span className="tvg-sk tvg-sk-line" />
                  <span className="tvg-sk tvg-sk-line short" />
                </li>
              ))}
            </ul>
          ) : youtube.error && !youtube.videos.length ? (
            <div className="tvg-empty" role="alert">
              <h3>YouTube replays could not be loaded.</h3>
              <p>{youtube.error}</p>
              <button type="button" className="tvg-btn" onClick={youtube.reload}>Try again</button>
            </div>
          ) : !ytShown.length ? (
            <div className="tvg-empty">
              <h3>{youtube.videos.length ? "No broadcasts match." : "No broadcasts yet."}</h3>
              <p>
                {youtube.videos.length
                  ? "Try another channel or type, or clear the search."
                  : "Past broadcasts from the tracks' channels will appear here."}
              </p>
              {youtube.videos.length > 0 && q && (
                <button type="button" className="tvg-btn" onClick={() => { setHorse(""); setParam({ horse: "" }); }}>
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="tvg-count">
                <strong>{ytShown.length}</strong>{" "}
                {kind === "card" ? (ytShown.length === 1 ? "race card" : "race cards") : ytShown.length === 1 ? "video" : "videos"} from{" "}
                {yt === "all" ? "all channels" : channelName(yt)}
                {q && <> matching “{urlHorse}”</>}
              </p>
              <ul className="tvg-grid">
                {ytShown.slice(0, limit).map((v) => (
                  <li key={v.id}>
                    <YouTubeCard
                      video={v}
                      channel={channelName(v.channelId)}
                      playing={watching?.id === v.id}
                      onWatch={() => watch(v.id)}
                    />
                  </li>
                ))}
              </ul>
              {ytShown.length > limit && (
                <button type="button" className="tvg-btn tvg-more" onClick={() => setLimit((n) => n + PAGE)}>
                  Show more ({ytShown.length - limit} left)
                </button>
              )}
            </>
          )
        ) : replaysLoading && !replays.length ? (
          <ul className="tvg-grid" aria-hidden="true">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="tvg-card tvg-skeleton">
                <span className="tvg-sk tvg-sk-thumb" />
                <span className="tvg-sk tvg-sk-line" />
                <span className="tvg-sk tvg-sk-line short" />
              </li>
            ))}
          </ul>
        ) : replaysError ? (
          <div className="tvg-empty" role="alert">
            <h3>Replays could not be loaded.</h3>
            <p>{replaysError}</p>
            <button type="button" className="tvg-btn" onClick={youtube.reload}>Try again</button>
          </div>
        ) : !shown.length ? (
          <div className="tvg-empty">
            <h3>{replays.length ? "No replays match." : "No replays yet."}</h3>
            <p>
              {replays.length
                ? "Try another track or surface, or clear the horse search."
                : "Finished races will appear here with their results."}
            </p>
            {replays.length > 0 && (
              <button type="button" className="tvg-btn" onClick={() => { setHorse(""); setParam({ horse: "", track: "", surface: "" }); }}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="tvg-count">
              <strong>{shown.length}</strong> {shown.length === 1 ? "replay" : "replays"}
              {q && <> with “{urlHorse}”</>}
            </p>
            <ul className="tvg-grid">
              {shown.map((r) => (
                <li key={r.id}>
                  <ReplayCard replay={r} query={q} onOpen={() => setOpen(r)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      )}

      {tab === "workouts" && <WorkoutShelf pane="workouts" />}
      {tab === "sales" && <WorkoutShelf pane="sales" />}
      {tab === "shows" && <WorkoutShelf pane="shows" />}

      {open && <ReplayDialog replay={open} query={q} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LivePoster({ title, track }: { title: string; track: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (String(event.origin).includes("youtube")) setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  if (ready) return null;
  return (
    <div className="tvg-live-poster">
      <strong>{track}</strong>
      <span>{title}</span>
      <span className="tvg-play" aria-hidden="true"><PlayIcon /></span>
    </div>
  );
}

function ChannelPicker({
  value,
  label,
  groups,
  liveIds,
  onChange,
}: {
  value: string;
  label: string;
  groups: { label: string; channels: YouTubeChannel[] }[];
  liveIds: Set<string>;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="tvg-picker">
      <button type="button" className="tvg-picker-btn" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        Channel · {label}
      </button>
      {open && (
        <div className="tvg-picker-sheet gx-glass" role="group" aria-label="Channel">
          <button type="button" aria-pressed={value === "all"} onClick={() => { onChange("all"); setOpen(false); }}>All channels</button>
          {groups.map((group) => (
            <div key={group.label}>
              <p>{group.label}</p>
              {group.channels.map((channel) => (
                <button key={channel.id} type="button" aria-pressed={value === channel.id} onClick={() => { onChange(channel.id); setOpen(false); }}>
                  {channel.name}{liveIds.has(channel.id) ? " · Live" : ""}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** A past YouTube broadcast, in the same card format as race replays. */
function YouTubeCard({ video: v, channel, playing, onWatch }: { video: YouTubeVideo; channel: string; playing: boolean; onWatch: () => void }) {
  const rows: [string, string][] = [
    ...(v.races !== null ? [["Races", String(v.races)] as [string, string]] : []),
    ...(v.firstPost ? [["First post", v.firstPost] as [string, string]] : []),
    ...(v.kind === "preview" ? [["Show", "Preview & handicapping"] as [string, string]] : []),
    ...(v.views !== null ? [["Views", new Intl.NumberFormat().format(v.views)] as [string, string]] : []),
  ];
  return (
    <article className={`tvg-card${playing ? " is-playing" : ""}`}>
      <button
        type="button"
        className="tvg-thumb"
        onClick={onWatch}
        aria-label={`Watch replay: ${v.heading}, ${broadcastDate(v)}`}
        aria-current={playing || undefined}
      >
        <img className="tvg-thumb-img" src={thumbnailUrl(v.id)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        <span className="tvg-brand-poster">
          <small>{channel}</small>
          <strong>{v.heading}</strong>
          <b>STAYBLZ.</b>
        </span>
        <span className="tvg-play" aria-hidden="true"><PlayIcon /></span>
        <span className="tvg-thumb-top" aria-hidden="true">
          <span className="tvg-chip">{channel}</span>
          {v.kind === "card" && <span className="tvg-chip is-grade">Full card</span>}
          {v.kind === "race" && <span className="tvg-chip">Race replay</span>}
          {v.kind === "preview" && <span className="tvg-chip">Preview</span>}
        </span>
        {playing ? (
          <span className="tvg-duration is-playing" aria-hidden="true">Now playing</span>
        ) : (
          videoLength(v.durationSec) && <span className="tvg-duration" aria-hidden="true">{videoLength(v.durationSec)}</span>
        )}
      </button>
      <div className="tvg-card-body">
        <div className="tvg-card-title">
          <h3>{v.heading}</h3>
          {v.races !== null && <span className="tvg-race-no">{v.races} races</span>}
        </div>
        <p className="tvg-meta">
          {broadcastDate(v)} · YouTube
        </p>
        {v.highlight ? (
          <p className="tvg-winner tvg-yt-note">
            <SparkIcon /> <span>{v.highlight}</span>
          </p>
        ) : (
          v.kind !== "card" && v.description && <p className="tvg-yt-desc">{v.description}</p>
        )}
        {rows.length > 0 && (
          <ol className="tvg-podium" aria-label="Broadcast details">
            {rows.map(([label, value]) => (
              <li key={label}>
                <span className="tvg-podium-name">{label}</span>
                <span className="tvg-podium-odds">{value}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}

/** Side panel while a YouTube replay plays in the main screen. */
function jumpedTitle(heading: string, race: string | null, approx: boolean) {
  if (!race) return "";
  const place = heading.split(" · ")[0] || heading;
  return `${place} · Race ${race}${approx ? " · Approx start" : ""}`;
}

function WatchingPanel({ video: v, channel, startSec, jumped }: { video: YouTubeVideo; channel: string; startSec: number; jumped: string }) {
  const views = viewCount(v.views);
  return (
    <>
      <div className="tvg-side-head">
        <span className="tvg-label">Now playing</span>
        <span className="tvg-chip is-replay">Replay</span>
      </div>
      <h2 className="tvg-now">{jumped || v.heading}</h2>
      <p className="tvg-side-time">{broadcastDate(v)}</p>
      <dl className="tvg-facts tvg-side-facts">
        <div><dt>Channel</dt><dd>{channel}</dd></div>
        {v.races !== null && <div><dt>Races</dt><dd>{v.races}</dd></div>}
        {v.firstPost && <div><dt>First post</dt><dd>{v.firstPost}</dd></div>}
        {videoLength(v.durationSec) && <div><dt>Length</dt><dd>{videoLength(v.durationSec)}</dd></div>}
        {views && <div><dt>Views</dt><dd>{views.replace(/ views?$/, "")}</dd></div>}
      </dl>
      {(v.highlight || v.kind !== "card") && <p className="tvg-side-note">{v.highlight ?? v.description}</p>}
      <div className="tvg-side-foot">
        <p>
          <a href={watchUrl(v.id, startSec)} target="_blank" rel="noopener noreferrer">Open on YouTube</a> · {v.title}
        </p>
      </div>
    </>
  );
}

function ReplayCard({ replay: r, query, onOpen }: { replay: Replay; query: string; onOpen: () => void }) {
  const win = winnerOf(r);
  const hit = query ? r.runners.find((x) => normalize(x.horse).includes(query)) : undefined;
  const podium = r.runners.filter((x) => x.pos && x.pos <= 3).sort((a, b) => (a.pos ?? 9) - (b.pos ?? 9));
  return (
    <article className="tvg-card">
      <button type="button" className="tvg-thumb" onClick={onOpen} aria-label={`Watch replay: ${r.title}, ${r.track} race ${r.raceNumber}`}>
        <span className={`tvg-thumb-art is-${r.surface.toLowerCase()}`} aria-hidden="true">
          <span className="tvg-rail" />
          <span className="tvg-rail is-2" />
        </span>
        <span className="tvg-play" aria-hidden="true"><PlayIcon /></span>
        <span className="tvg-thumb-top" aria-hidden="true">
          <span className="tvg-chip">{r.track}</span>
          {r.grade && <span className="tvg-chip is-grade">{r.grade}</span>}
        </span>
        {r.duration !== undefined && <span className="tvg-duration" aria-hidden="true">{formatDuration(r.duration)}</span>}
      </button>
      <div className="tvg-card-body">
        <div className="tvg-card-title">
          <h3>{r.title}</h3>
          <span className="tvg-race-no">R{r.raceNumber}</span>
        </div>
        <p className="tvg-meta">
          {raceDate(r.date)} · {r.distance} · {r.surface}
          {r.winningTime && <> · <span className="tvg-mono">{r.winningTime}</span></>}
        </p>
        {hit ? (
          <p className="tvg-hit">
            <strong>{hit.horse}</strong> finished{" "}
            <span className={`tvg-pos${hit.pos === 1 ? " is-win" : hit.pos && hit.pos <= 3 ? " is-place" : ""}`}>
              {hit.pos ? ordinal(hit.pos) : "—"}
            </span>
          </p>
        ) : (
          win && (
            <p className="tvg-winner">
              <TrophyIcon /> <strong>{win.horse}</strong>
              {win.jockey && <small> · {win.jockey}</small>}
            </p>
          )
        )}
        <ol className="tvg-podium" aria-label="Top three">
          {podium.map((x) => (
            <li key={x.horse} className={hit?.horse === x.horse ? "is-hit" : undefined}>
              <span className="tvg-podium-pos">{x.pos}</span>
              <span className="tvg-podium-name">{x.horse}</span>
              <span className="tvg-podium-odds">{x.odds}</span>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}

function ReplayDialog({ replay: r, query, onClose }: { replay: Replay; query: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      before?.focus();
    };
  }, [onClose]);
  const finishers = [...r.runners].sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
  return (
    <div className="tvg-dialog-wrap">
      <button type="button" className="tvg-scrim" aria-label="Close replay" tabIndex={-1} onClick={onClose} />
      <div className="tvg-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="tvg-dialog-title">
        <header className="tvg-dialog-head">
          <div>
            <span className="tvg-label">
              Replay · {r.track} · Race {r.raceNumber}
            </span>
            <h2 id="tvg-dialog-title">{r.title}</h2>
          </div>
          <button ref={closeRef} type="button" className="tvg-icon-btn" aria-label="Close replay" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <div className="tvg-dialog-body">
          <div className="tvg-video">
            {r.videoUrl ? (
              <video src={r.videoUrl} controls playsInline preload="metadata" />
            ) : (
              <div className="tvg-video-empty">
                <TvIcon />
                <p>The video for this race isn't available yet. Full results are below.</p>
              </div>
            )}
          </div>
          <dl className="tvg-facts">
            <div><dt>Date</dt><dd>{raceDate(r.date)}</dd></div>
            <div><dt>Distance</dt><dd>{r.distance}</dd></div>
            <div><dt>Surface</dt><dd>{r.surface}</dd></div>
            {r.grade && <div><dt>Grade</dt><dd>{r.grade}</dd></div>}
            {r.purse && <div><dt>Purse</dt><dd>{r.purse}</dd></div>}
            {r.winningTime && <div><dt>Final time</dt><dd className="tvg-mono">{r.winningTime}</dd></div>}
          </dl>
          <div className="tvg-results">
            <table>
              <caption>Official finish</caption>
              <thead>
                <tr>
                  <th scope="col">Pos</th>
                  <th scope="col">Horse</th>
                  <th scope="col">Post</th>
                  <th scope="col">Jockey</th>
                  <th scope="col">Trainer</th>
                  <th scope="col">Odds</th>
                  <th scope="col">Margin</th>
                </tr>
              </thead>
              <tbody>
                {finishers.map((x) => {
                  const hit = !!query && normalize(x.horse).includes(query);
                  return (
                    <tr key={x.horse} className={hit ? "is-hit" : undefined}>
                      <td>
                        <span className={`tvg-pos${x.pos === 1 ? " is-win" : x.pos && x.pos <= 3 ? " is-place" : ""}`}>
                          {x.pos ? ordinal(x.pos) : "DNF"}
                        </span>
                      </td>
                      <th scope="row">{x.horse}</th>
                      <td className="tvg-mono">{x.post ?? "—"}</td>
                      <td>{x.jockey ?? "—"}</td>
                      <td>{x.trainer ?? "—"}</td>
                      <td className="tvg-mono">{x.odds ?? "—"}</td>
                      <td className="tvg-mono">{x.pos === 1 ? "—" : x.margin || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}