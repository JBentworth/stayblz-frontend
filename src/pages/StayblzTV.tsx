import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import TvPlayer from "../components/tv/TvPlayer";
import TvPassOffer from "../components/billing/TvPassOffer";
import VolumeControl, { withPlayerApi } from "../components/tv/VolumeControl";
import CastControl from "../components/tv/CastControl";
import { TV_NAME } from "../components/tv/brand";
import {
  normalize,
  ordinal,
  winnerOf,
  type Replay,
} from "../components/tv/replays";
import {
  BREEDS,
  broadcastDate,
  isVideoId,
  channelLiveUrl,
  replayEmbedUrl,
  isYoutubePlaceholderFrame,
  thumbnailMaxUrl,
  thumbnailUrl,
  useYouTubeReplays,
  videoLength,
  viewCount,
  watchUrl,
  type YouTubeChannel,
  type YouTubeVideo,
} from "../components/tv/youtube";
import SearchMiss from "../components/community/SearchMiss";
import "../components/overview/overview.css";
import "../components/tv/tv.css";
import "../components/tv/tv-glass.css";
import "../components/tv/today-card.css";
import { fmt, fmtDate, fmtDay, zoneDateInput } from "../appTime";
import { todayISO } from "../components/racing/format";
import { WorkoutShelf } from "../components/tv/WorkoutRows";
import { TilePreview } from "../components/tv/TilePreview";
import { AlertBell, AlertHost } from "../tv/tvAlerts";
import SaddleTowel from "../components/SaddleTowel";
import { pickLiveSource } from "../tv/liveBroadcasts";
import TodayCard from "../components/tv/TodayCard";
import { HorseDialog } from "../components/stayblz-data/FormFavLists";
import { RaceDialog } from "../components/stayblz-data/formfavDialogs";
import type { RaceWhere } from "../components/stayblz-data/formfavApi";
import "../components/stayblz-data/stayblz-data.css";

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

/** True when one label already names the same track as the other. */
function sameTrack(value: string | null | undefined, other: string | null | undefined) {
  const left = (value ?? "").trim().toLowerCase();
  const right = (other ?? "").trim().toLowerCase();
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

/** Keep a track name or race label together when a Live now line wraps. */
function keepPlaceTogether(text: string, place?: string | null) {
  const value = text.trim();
  if (!value) return value;
  const name = (place ?? "").trim();
  const race = value.match(/^(.*?)(\bRace\s+#?\d+\b)(.*)$/i);
  const body = race ? (
    <>
      {race[1]}
      <span className="tvg-nowrap">{race[2]}</span>
      {race[3]}
    </>
  ) : value;
  if (!name || !value.endsWith(name)) return body;
  return (
    <>
      {value.slice(0, value.length - name.length)}
      <span className="tvg-nowrap">{name}</span>
    </>
  );
}

/** How often the page re-checks what's on, so it switches to live (or back) without a reload. */
const REFRESH_MS = 60_000;
/** Broadcast cards shown at first, and added per "Show more". */
const PAGE = 24;
const watchers = (n: number | null) => (n === null ? null : `${new Intl.NumberFormat(undefined, { notation: n >= 10_000 ? "compact" : "standard" }).format(n)} watching`);

const startTime = (iso: string) =>
  fmt(iso, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const raceDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? fmtDay(iso) : fmtDate(iso));

/* ---------- Broadcast search ---------- */
/** The chip each kind of broadcast shows on its card. */
const KIND_LABEL: Record<YouTubeVideo["kind"], string> = { card: "Full card", race: "Race replay", preview: "Preview", video: "" };

/** Small words a search can leave out ("race card at Finger Lakes"). Kept when nothing else was typed. */
const FILLER = new Set(["at", "the", "of", "in", "on", "for", "a", "an", "and"]);
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** Strips st/nd/rd/th from numbers in normalized text: "24th" → "24". */
const plainNumbers = (text: string) => text.replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "$1");

/** A search as normalized words: "Tue, Nov 24th at" → ["tue", "nov", "24"]. Filler words drop out unless they are all there is. */
function searchWords(query: string) {
  const words = plainNumbers(normalize(query)).split(" ").filter(Boolean);
  const kept = words.filter((w) => !FILLER.has(w));
  return kept.length ? kept : words;
}

/**
 * The month or weekday a word names ("nov", "november", "tues"), or null. `sure` is false for a short form or "may":
 * those are also ordinary words ("Del Mar", "Sun Ray") and only count as a date beside a day number.
 */
function calendarWord(word: string, names: string[]) {
  if (word.length < 3) return null;
  const index = names.findIndex((name) => name.startsWith(word));
  return index < 0 ? null : { index, sure: word === names[index] && word !== "may" };
}

/** A search split in two: date parts, which must be the broadcast's own date, and words, which may match any card text. */
type BroadcastSearch = { words: string[]; dates: string[]; years: number[]; months: number[]; days: number[]; weekdays: number[] };

const pad2 = (n: number) => String(n).padStart(2, "0");
const isoDayOf = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad2(m)}-${pad2(d)}` : null);

/**
 * Reads the date in a search so it is matched against the broadcast's date, not its other text ("Nov 5" must not
 * match a Nov 24 clip of race 5). Dates: "2026-11-24", "11/24/2026", month and weekday names ("Tue, Nov 24th",
 * "24 November", "Tuesday"), day numbers beside them and, with any of those, a year. A short form ("Mar", "Sun")
 * stays an ordinary word unless a day number is next to it. Everything else is matched as card text.
 */
function parseBroadcastSearch(query: string): BroadcastSearch {
  const dates: string[] = [];
  const take = (all: string, y: number, m: number, d: number) => {
    const iso = isoDayOf(y, m, d);
    if (!iso) return all;
    dates.push(iso);
    return " ";
  };
  const rest = query
    .replace(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g, (all, y, m, d) => take(all, +y, +m, +d))
    .replace(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g, (all, m, d, y: string) => take(all, y.length === 2 ? 2000 + +y : +y, +m, +d));
  const words = searchWords(rest);
  const month = words.map((w) => calendarWord(w, MONTH_NAMES));
  const weekday = words.map((w) => calendarWord(w, WEEKDAY_NAMES));
  const isDay = (i: number) => /^\d{1,2}$/.test(words[i] ?? "") && +words[i] >= 1 && +words[i] <= 31;
  const beside = (i: number, test: (j: number) => boolean) => test(i - 1) || test(i + 1);
  const dateMonth = words.map((_, i) => !!month[i] && (month[i]!.sure || beside(i, isDay)));
  const dateWeekday = words.map((_, i) => !!weekday[i] && (weekday[i]!.sure || beside(i, (j) => isDay(j) || dateMonth[j])));
  // A month, or a weekday with no month beside it, takes one day number: the one after it ("November 24"), else the
  // one before ("24 November"). Other numbers stay card text: in "Race 5 November 24" the 5 is the race.
  const dateDay = words.map(() => false);
  const takeDay = (i: number) => {
    if (isDay(i + 1) && !dateDay[i + 1]) dateDay[i + 1] = true;
    else if (isDay(i - 1) && !dateDay[i - 1]) dateDay[i - 1] = true;
  };
  words.forEach((_, i) => {
    if (dateMonth[i] || (dateWeekday[i] && !beside(i, (j) => dateMonth[j]))) takeDay(i);
  });
  const anyDate = dates.length > 0 || [...dateMonth, ...dateDay, ...dateWeekday].includes(true);
  const search: BroadcastSearch = { words: [], dates, years: [], months: [], days: [], weekdays: [] };
  words.forEach((w, i) => {
    if (dateMonth[i]) search.months.push(month[i]!.index + 1);
    else if (dateWeekday[i]) search.weekdays.push(weekday[i]!.index);
    else if (dateDay[i]) search.days.push(+w);
    else if (anyDate && /^(19|20)\d{2}$/.test(w)) search.years.push(+w);
    else search.words.push(w);
  });
  return search;
}

const hasDateParts = (s: BroadcastSearch) =>
  s.dates.length + s.years.length + s.months.length + s.days.length + s.weekdays.length > 0;
const searchIsEmpty = (s: BroadcastSearch) => !s.words.length && !hasDateParts(s);

/** A broadcast ready for search: its card text, normalized, and its date (race day, else publish day in Mountain time). */
type BroadcastIndex = { text: string; date: { iso: string; y: number; m: number; d: number; weekday: number } | null };

/**
 * Everything a broadcast card shows, normalized for search: the YouTube title and description, the heading
 * ("Tuesday race card"), channel and track, the date as the card shows it ("Tue, Nov 24, 2026") plus the long,
 * ISO and numeric forms ("Tuesday, November 24, 2026", "2026-11-24", "11/24/2026"), and the kind chip.
 * The date is the race day when the title names one, else the publish date in Stayblz (Mountain) time, as on the card.
 */
function broadcastIndex(v: YouTubeVideo, channel: YouTubeChannel | undefined): BroadcastIndex {
  const day = v.raceDay ?? zoneDateInput(v.publishedAt);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const dates = valid
    ? [
        day,
        fmtDay(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
        fmtDay(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
        fmtDay(day, { month: "numeric", day: "numeric", year: "numeric" }),
      ]
    : [];
  const text = plainNumbers(
    normalize(
      [v.title, v.heading, v.description, v.highlight, channel?.name, channel?.track, broadcastDate(v), ...dates, KIND_LABEL[v.kind]]
        .filter(Boolean)
        .join(" "),
    ),
  );
  if (!valid) return { text, date: null };
  const [y, m, d] = day.split("-").map(Number);
  return { text, date: { iso: day, y, m, d, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() } };
}

/**
 * One search word in card text (normalized, padded with spaces). Numbers must be whole ("24" is not "2024");
 * words of 4+ letters may sit inside a word ("lamitos" finds "Los Alamitos"); shorter ones must start a word
 * ("on" does not find "racing").
 */
function wordFound(padded: string, word: string) {
  if (/^\d+$/.test(word)) return padded.includes(` ${word} `);
  if (word.length >= 4) return padded.includes(word);
  return padded.includes(` ${word}`);
}

/** Every date part names the broadcast's own date, and every other word is somewhere in its card text. */
function matchesBroadcast(b: BroadcastIndex, s: BroadcastSearch) {
  if (hasDateParts(s)) {
    const d = b.date;
    if (!d) return false;
    if (
      !s.dates.every((x) => x === d.iso) ||
      !s.years.every((x) => x === d.y) ||
      !s.months.every((x) => x === d.m) ||
      !s.days.every((x) => x === d.d) ||
      !s.weekdays.every((x) => x === d.weekday)
    )
      return false;
  }
  const padded = ` ${b.text} `;
  return s.words.every((w) => wordFound(padded, w));
}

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
const CloseIcon = ({ size = 14 }: { size?: number }) => (<svg {...I} width={size} height={size}><path d="M18 6 6 18M6 6l12 12" /></svg>);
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
  const preview = !live && status?.state !== "upcoming" && status?.latest && isVideoId(status.latest.videoId) ? status.latest : null;
  const badge = live ? "Live" : status?.state === "upcoming" ? "Coming up" : preview ? null : status ? "Off air" : null;
  const now = useClock(upcoming);

  /* ---------- Replays, search & filters (kept in the address) ---------- */
  const replays: Replay[] = [];
  const replaysLoading = false;
  const replaysError = "";
  const [params, setParams] = useSearchParams();
  const urlHorse = (params.get("horse") ?? "").slice(0, 60);
  const [horse, setHorse] = useState(urlHorse);
  const [narrowSearch, setNarrowSearch] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const sync = () => setNarrowSearch(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  /**
   * Search values this box wrote to the address that haven't come back yet. When one comes back it is the box's own
   * write, and the box may already hold newer letters typed meanwhile, so it is left alone. Any other change of
   * ?horse= (Back/Forward, Clear search, a link) still replaces what the box shows.
   */
  const sentHorse = useRef<string[]>([]);
  /** The search box's pending 250ms address write, so Back/Forward can cancel it at once. */
  const pendingWrite = useRef<number | undefined>(undefined);
  useEffect(() => {
    const own = sentHorse.current.indexOf(urlHorse);
    if (own >= 0) {
      sentHorse.current = sentHorse.current.slice(own + 1);
      return;
    }
    sentHorse.current = [];
    setHorse((typed) => (typed.trim() === urlHorse ? typed : urlHorse));
  }, [urlHorse]);
  /**
   * Back/Forward: show the restored entry's search straight from the address. React Router can render two quick
   * history changes as one, so ?horse= may look unchanged to the effect above and the box would keep the old text.
   */
  useEffect(() => {
    const onHistoryMove = () => {
      window.clearTimeout(pendingWrite.current); // first: an older write must never land on the restored entry
      pendingWrite.current = undefined;
      sentHorse.current = [];
      const restored = (new URLSearchParams(window.location.search).get("horse") ?? "").slice(0, 60);
      setHorse((typed) => (typed.trim() === restored ? typed : restored));
    };
    window.addEventListener("popstate", onHistoryMove);
    return () => window.removeEventListener("popstate", onHistoryMove);
  }, []);
  useEffect(() => {
    if (horse.trim() === urlHorse) return;
    const t = window.setTimeout(() => {
      pendingWrite.current = undefined;
      const next = horse.trim();
      if ((liveParams().get("horse") ?? "") === next) return; // address already says this
      sentHorse.current.push(next);
      setParam({ horse: next });
    }, 250);
    pendingWrite.current = t;
    return () => {
      window.clearTimeout(t);
      if (pendingWrite.current === t) pendingWrite.current = undefined;
    };
  }, [horse]);
  const track = params.get("track") ?? "";
  const surface = params.get("surface") ?? "";
  /** Replays are the track channels from GET /api/tv/youtube. There is no /api/tv/replays. */
  const yt = params.get("yt") || "all";
  /** Broadcast type filter (?type=): "all" or a video kind. */
  const typeParam = params.get("type");
  const watchId = params.get("watch") ?? "";
  /**
   * The address's query as it is right now. React Router renders location changes in a transition, so `params`
   * can lag behind the address bar, and a write that fires later (the search box's 250ms write) keeps the `params`
   * of the render that scheduled it. Starting from the live address keeps every write from dropping newer params.
   */
  const liveParams = () => new URLSearchParams(window.location.search);
  function setParam(changes: Record<string, string>) {
    const next = liveParams();
    for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k));
    setParams(next, { replace: true });
  }
  /** Drop a pending search-box write so Close, Clear, or a new search cannot be overwritten. */
  function cancelPendingSearch() {
    window.clearTimeout(pendingWrite.current);
    pendingWrite.current = undefined;
  }
  /** Run a TV horse search now: box, address, and Horse finder all follow this name. */
  function runHorseSearch(name: string) {
    cancelPendingSearch();
    const next = name.trim().slice(0, 60);
    sentHorse.current = [];
    setHorse(next);
    setParam({ horse: next });
    if (next) {
      window.setTimeout(() => document.getElementById("tvg-finder")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }
  }
  /** Close the Horse finder, clear the query, and put the caret back in the search box. */
  function closeFinder() {
    cancelPendingSearch();
    sentHorse.current = [];
    setHorse("");
    setParam({ horse: "" });
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  }
  const asked = parseTab(params.get("tab"));
  const somethingLive = status?.state === "live" || (status?.live?.length ?? 0) > 0;
  const deepLive = !!(params.get("live") || params.get("stream") || params.get("track"));
  const tab: TvTab = asked
    ?? (params.get("watch") || params.get("yt") ? "replays" : null)
    ?? (deepLive ? "live" : null)
    ?? (status == null || somethingLive ? "live" : parseTab(localStorage.getItem(TAB_KEY)) ?? "live");
  function chooseTab(next: TvTab) {
    localStorage.setItem(TAB_KEY, next);
    setParam({ tab: next });
  }
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsMore, setTabsMore] = useState(false);
  const [tabsLess, setTabsLess] = useState(false);
  const syncTabsHint = useCallback(() => {
    const row = tabsRef.current;
    if (!row) return;
    setTabsMore(row.scrollWidth - row.clientWidth - row.scrollLeft > 8);
    setTabsLess(row.scrollLeft > 8);
  }, []);
  useEffect(() => {
    const row = tabsRef.current;
    if (!row) return;
    if (window.innerWidth <= 900) {
      if (tab === "live") row.scrollTo({ left: 0 });
      else {
        const selected = row.querySelector<HTMLElement>("button[aria-selected='true']");
        selected?.scrollIntoView({ inline: "nearest", block: "nearest" });
      }
    }
    syncTabsHint();
    row.addEventListener("scroll", syncTabsHint, { passive: true });
    window.addEventListener("resize", syncTabsHint);
    return () => {
      row.removeEventListener("scroll", syncTabsHint);
      window.removeEventListener("resize", syncTabsHint);
    };
  }, [tab, syncTabsHint]);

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
  const [finderHorse, setFinderHorse] = useState<{ name: string; card?: import("../share/horseCardFacts").HorseCardFacts } | null>(null);
  const [finderRace, setFinderRace] = useState<RaceWhere | null>(null);
  const latest = sorted[0];

  /* ---------- YouTube broadcasts ---------- */
  const youtube = useYouTubeReplays();
  const channelName = (id: string) => youtube.channels.find((c) => c.id === id)?.name ?? "YouTube";
  // All channels together lead with race cards (single-race clips would bury them); one channel shows everything.
  // A search looks through every type unless a type was picked (?type=), so a match isn't hidden by that default.
  const typeValue = typeParam ?? (yt === "all" && !q && youtube.videos.some((v) => v.kind === "card") ? "card" : "all");
  const kind = typeValue === "all" ? "" : typeValue;
  const search = useMemo(() => parseBroadcastSearch(urlHorse), [urlHorse]);
  /** Each broadcast's searchable card text and date, built once per broadcast list (not again for every search). */
  const ytIndex = useMemo(() => {
    const byId = new Map(youtube.channels.map((c) => [c.id, c]));
    return new Map(youtube.videos.map((v) => [v.id, broadcastIndex(v, byId.get(v.channelId))]));
  }, [youtube.videos, youtube.channels]);
  /** Broadcasts that match the search, in any word order (all channels and types). */
  const ytMatches = useMemo(() => {
    if (searchIsEmpty(search)) return youtube.videos;
    return youtube.videos.filter((v) => {
      const indexed = ytIndex.get(v.id);
      return !!indexed && matchesBroadcast(indexed, search);
    });
  }, [youtube.videos, ytIndex, search]);
  const ytShown = ytMatches.filter((v) => (yt === "all" || v.channelId === yt) && (!kind || v.kind === kind));
  /** The broadcast list hasn't arrived yet: the Horse finder waits instead of saying nothing matches. */
  const broadcastsLoading = youtube.loading && !youtube.videos.length;
  /**
   * Opens Replays on the matching broadcasts. When a channel or type hides any of them, it is cleared, so Replays
   * shows exactly the number the Horse finder announced.
   */
  function showMatchingReplays() {
    localStorage.setItem(TAB_KEY, "replays");
    setParam({ tab: "replays", ...(ytShown.length === ytMatches.length ? {} : { yt: "", type: "" }) });
    // After the list renders (it may be a tab switch away), bring it into view.
    window.setTimeout(() => document.getElementById("tvg-replays-title")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }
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
  // ?live=, ?stream=, and ?track= open that broadcast when it is still on air.
  const current = pickLiveSource(sources, { live: params.get("live"), stream: params.get("stream"), track: params.get("track") });
  const tracksLive = sources.filter((x) => x.id !== FEATURED);
  const latestEndedToday = !!status?.latest?.endedAt && zoneDateInput(new Date(status.latest.endedAt)) === todayISO();
  const soleLiveTrack = tracksLive.length === 1 ? tracksLive[0]! : null;
  const [heldEntries, setHeldEntries] = useState<{ track: string; name: string; title: string } | null>(null);
  useEffect(() => {
    if (!live || !current) return;
    const liveTrack = current.track || (current.id === FEATURED && soleLiveTrack ? soleLiveTrack.track || soleLiveTrack.name : "");
    setHeldEntries({
      track: liveTrack || current.track || current.name,
      name: current.id === FEATURED && soleLiveTrack ? soleLiveTrack.name : current.name,
      title: current.title,
    });
  }, [live, current?.id, current?.track, current?.name, current?.title, soleLiveTrack?.id, soleLiveTrack?.track, soleLiveTrack?.name]);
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
  const entriesChannelId = live && current && current.id !== FEATURED ? current.id : status?.latest?.channelId ?? null;
  const catalogTrack = entriesChannelId ? youtube.channels.find((channel) => channel.id === entriesChannelId)?.track ?? null : null;
  const entriesVideoId = live && current?.videoId ? current.videoId : status?.latest?.videoId ?? null;
  const entriesVideo = entriesVideoId ? youtube.videos.find((video) => video.id === entriesVideoId) ?? null : null;
  const entriesRaceDay = entriesVideo?.raceDay ?? null;
  const entriesInstant = live && current?.startedAt ? current.startedAt : status?.latest?.endedAt ?? null;
  const entriesDate = entriesRaceDay || (entriesInstant ? zoneDateInput(new Date(entriesInstant)) : todayISO());
  const previewDay = preview ? fmtDay(entriesRaceDay || zoneDateInput(new Date(preview.endedAt)), { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "";
  const entriesSource = watching
    ? null
    : live && current
      ? {
          tracksLabel:
            (current.id !== FEATURED ? current.track : null) ||
            (current.id === FEATURED && soleLiveTrack ? soleLiveTrack.track : null) ||
            catalogTrack ||
            "",
          date: entriesDate,
          title: current.title,
          description: entriesVideo?.description ?? "",
          runners: status?.runners ?? [],
          ended: false,
        }
      : latestEndedToday
        ? {
            tracksLabel: catalogTrack || heldEntries?.track || "",
            date: entriesDate,
            title: heldEntries?.title || status?.latest?.title || "",
            description: entriesVideo?.description ?? "",
            runners: [],
            ended: true,
          }
        : null;
  const castYoutubeHref = watching
    ? watchUrl(watching.id)
    : preview
      ? watchUrl(preview.videoId)
      : current?.videoId && isVideoId(current.videoId)
        ? watchUrl(current.videoId)
        : current && current.id !== FEATURED
          ? channelLiveUrl(current.id)
          : "";
  const screenRef = useRef<HTMLElement>(null);
  /** Pushes a history entry, so the browser's Back button also returns to live. */
  function watch(id: string) {
    const next = liveParams();
    if (id) next.set("watch", id);
    else next.delete("watch");
    setParams(next);
    if (id) screenRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const backLabel = live ? "Back to live" : "Close replay";

  const liveSideCompact = live && !watching && !preview;

  return (
    <div className="tvg">
      <AlertHost />
      <div id="page-note-slot" className="tvg-page-notes" />
      <div id="install-note-slot" className="tvg-page-notes" />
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
            runHorseSearch(horse);
          }}
        >
          <SearchIcon />
          <input
            ref={searchInputRef}
            type="search"
            value={horse}
            maxLength={60}
            placeholder={narrowSearch ? "Find a horse" : "Find a horse, track or sale"}
            aria-label="Search for a horse in live races and replays"
            onChange={(e) => {
              const next = e.target.value;
              setHorse(next);
              // Emptying the box dismisses the Horse finder at once. Do not reset the box:
              // the next letters may already be on their way in.
              if (!next.trim() && (urlHorse || liveParams().get("horse"))) {
                cancelPendingSearch();
                sentHorse.current.push("");
                setParam({ horse: "" });
              }
            }}
            enterKeyHint="search"
          />
          {horse && (
            <button type="button" className="tvg-icon-btn" aria-label="Clear search" onClick={closeFinder}>
              <CloseIcon />
            </button>
          )}
          <button type="submit" className="tvg-btn tvg-btn-primary">Search</button>
        </form>
      </header>

      {/* ---------- Stage: player + side panel ---------- */}
      <div className={`tvg-stage${entriesSource ? " has-card" : ""}${liveSideCompact ? " is-live-side" : ""}`}>
        <section
          ref={screenRef}
          className={`tvg-screen${watching || preview ? " is-replay has-bar" : live ? " is-live has-bar" : " is-billboard"}`}
          aria-label={`${TV_NAME} player`}
        >
          <span className="tvg-scan" aria-hidden="true" />
          {watching || live || preview ? (
            // A strip above the video, not on it: YouTube's player keeps its own controls at the
            // top corners (unmute top left, volume/captions/settings top right).
            <div className="tvg-screen-bar">
              {watching || preview ? (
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
                {watching ? `${watching.heading} · ${broadcastDate(watching)}` : preview ? `${preview.channelName} · ${previewDay}` : current?.id === FEATURED ? (status?.title || current.title || "") : current ? (liveHeading(current) || status?.title || "") : status?.title ?? ""}
              </span>
              {(watching || (current && !passNeeded)) && (
                <>
                  <VolumeControl key={watching?.id ?? current?.id} screen={screenRef} />
                  <CastControl key={`cast-${watching?.id ?? current?.id ?? "live"}`} screen={screenRef} youtubeHref={castYoutubeHref} />
                </>
              )}
              {watching && (
                <button type="button" className="tvg-btn tvg-btn-primary tvg-back-live" onClick={() => watch("")}>
                  {live ? <LiveIcon /> : <CloseIcon />} {backLabel}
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
          {watching || preview ? (
              <div className="tvg-player">
                <iframe
                  key={watching?.id ?? preview?.videoId}
                  className="tv-video tv-embed"
                  src={withPlayerApi(replayEmbedUrl(watching?.id ?? preview?.videoId ?? ""))}
                  title={watching ? `Replay: ${watching.heading}, ${broadcastDate(watching)}` : `Replay: ${preview?.channelName}, ${previewDay}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  // The site sends no referrer; YouTube's player refuses to start without one.
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
          ) : live && current && !passNeeded ? (
            <div className="tvg-player">
              <TvPlayer key={current.id} channel={current.id === FEATURED ? undefined : current.id} onOffAir={load} />
              <LivePoster videoId={current.videoId} />
            </div>
          ) : (
            <div className="tvg-screen-inner">
              {status?.latest?.videoId && isVideoId(status.latest.videoId) && (
                <>
                  <iframe
                    className="tvg-preview"
                    title="Muted preview"
                    src={`https://www.youtube-nocookie.com/embed/${status.latest.videoId}?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1`}
                    allow="autoplay; encrypted-media"
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                  <LivePoster videoId={status.latest.videoId} />
                </>
              )}
              {!status && !error && (
                <div className="tvg-load" role="status" aria-label="Checking what's on">
                  <span />
                  <span />
                  <span />
                </div>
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
        <aside className={`tvg-side gx-glass${watching || preview || live || upcoming ? "" : " is-quiet"}${liveSideCompact ? " is-compact" : ""}`} aria-label={watching || preview ? "Now playing" : "On air"}>
          {watching ? (
            <WatchingPanel
              video={watching}
              channel={channelName(watching.channelId)}
              backLabel={backLabel}
              onBack={() => watch("")}
            />
          ) : preview ? (
            <>
              <div className="tvg-side-head"><span className="tvg-label">Replay</span></div>
              <h2 className="tvg-now">{preview.title || preview.channelName}</h2>
              <p className="tvg-side-time">{preview.channelName} · <time dateTime={entriesDate}>{previewDay}</time></p>
            </>
          ) : (
          <>
          {live && current && current.id !== FEATURED ? (
            <p className="tvg-side-time">
              <span className="tvg-side-track">{current.track || current.name}</span>
              {current.viewers !== null && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="tvg-nowrap">{watchers(current.viewers)}</span>
                </>
              )}
            </p>
          ) : (live || upcoming) && (
          <>
          <div className="tvg-side-head">
            <span className="tvg-label">{live ? (current?.track || current?.name || "On air") : "Up next"}</span>
          </div>
          {live ? null : (
            <h2 className="tvg-now">{status?.title ?? "Next broadcast"}</h2>
          )}
          </>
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
                        {(() => {
                          const detail = different(x.title, x.name) || different(x.track, x.name);
                          const labels = [x.track, x.name].map((value) => (value ?? "").trim().toLowerCase());
                          if (!detail || labels.includes(detail.trim().toLowerCase())) return null;
                          return <small>{keepPlaceTogether(detail, x.track || x.name)}</small>;
                        })()}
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
                      <SaddleTowel program={i + 1} />
                      <button type="button" onClick={() => setFinderHorse({ name })}>
                        {name}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            sources.length <= 1 && (live || upcoming) && !(live && current && current.id !== FEATURED) && (
              <p className="tvg-side-note">
                The field for this race will appear here when it's published.
              </p>
            )
          )}
          {!live && (
            <div className="tvg-side-foot">
              <Link className="tvg-btn" to="/updates">
                See Updates
              </Link>
            </div>
          )}
          </>
          )}
        </aside>
        {entriesSource ? (
          <TodayCard
            tracksLabel={entriesSource.tracksLabel}
            date={entriesSource.date}
            title={entriesSource.title}
            description={entriesSource.description}
            runners={entriesSource.runners}
            ended={entriesSource.ended}
            namedUnderPlayer={live && current && current.id !== FEATURED ? (current.track || current.name) : ""}
          />
        ) : null}
      </div>

      <div className={`tvg-tabs-wrap${tabsMore ? " has-more" : ""}${tabsLess ? " has-less" : ""}`}>
        <div ref={tabsRef} className="tvg-tabs gx-glass" role="tablist" aria-label="What to watch">
          {TV_TABS.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => chooseTab(id)}>
              {id === "live" ? "Live" : id === "replays" ? "Replays" : id === "workouts" ? "Workouts" : id === "sales" ? "Sales" : "Shows"}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Horse finder ---------- */}
      {q && (
        <section id="tvg-finder" className="tvg-finder gx-glass" aria-labelledby="tvg-finder-title" aria-live="polite">
          <header className="tvg-section-head tvg-finder-head">
            <span className="tvg-num" aria-hidden="true"><SearchIcon /></span>
            <div>
              <h2 id="tvg-finder-title">Horse finder</h2>
              <p>
                {finder.length
                  ? `${finder.length} ${finder.length === 1 ? "horse matches" : "horses match"} “${urlHorse}”`
                  : broadcastsLoading
                    ? `Looking for “${urlHorse}”…`
                    : ytMatches.length
                      ? `No horse in a live race or replay is named “${urlHorse}”.`
                      : `Nothing in a live race or replay is named “${urlHorse}”.`}
              </p>
            </div>
            <button type="button" className="tvg-finder-close gx-glass" aria-label="Close Horse finder" onClick={closeFinder}>
              <CloseIcon size={16} />
              <span>Close</span>
            </button>
          </header>
          {finder.length === 0 && !broadcastsLoading && ytMatches.length === 0 && (
            <SearchMiss key={urlHorse} query={urlHorse} onHint={runHorseSearch} />
          )}
          {finder.length > 0 && (
            <ul className="tvg-finder-list">
              {finder.map((h) => {
                const wins = h.races.filter((r) => r.pos === 1).length;
                return (
                  <li key={h.name} className="tvg-horse">
                    <div className="tvg-horse-head">
                      <span className="tvg-horse-avatar" aria-hidden="true">{h.name.charAt(0)}</span>
                      <div>
                        <h3>
                          <button type="button" className="tvg-horse-open" onClick={() => setFinderHorse({ name: h.name })}>
                            {h.name}
                          </button>
                        </h3>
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
          {/* Broadcasts are not horses: they get their own line and a way to the Replays list. */}
          {ytMatches.length > 0 && (
            <div className="tvg-finder-broadcasts" role="group" aria-label="Matching broadcasts">
              <p>
                <strong>
                  {ytMatches.length} {ytMatches.length === 1 ? "broadcast matches" : "broadcasts match"} “{urlHorse}”
                </strong>{" "}
                in Replays.
              </p>
              <button type="button" className="tvg-btn tvg-btn-sm" onClick={showMatchingReplays}>
                <ReplayIcon /> See matching replays
              </button>
            </div>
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
                  <article className={`tvg-card${on ? " is-playing" : ""}${tracksLive.length === 1 ? " is-solo" : ""}`}>
                    <button type="button" className="tvg-thumb" onClick={() => playLive(x.id)} aria-label={`Watch live: ${x.name}`} aria-current={on || undefined}>
                      <LiveThumb videoId={x.videoId} eyebrow={eyebrow} heading={tracksLive.length === 1 ? (x.track || x.name) : heading} />
                      <span className="tvg-play" aria-hidden="true"><PlayIcon /></span>
                      <span className="tvg-thumb-top" aria-hidden="true">
                        <span className="tvg-chip">{tracksLive.length === 1 ? (x.track || x.name) : heading}</span>
                      </span>
                      {on && <span className="tvg-duration is-playing" aria-hidden="true">Now playing</span>}
                    </button>
                    <div className="tvg-card-body">
                      <div className="tvg-card-title">
                        <h3>{tracksLive.length === 1 ? (x.track || x.name) : heading}</h3>
                      </div>
                      <p className="tvg-meta">
                        {[
                          sameTrack(x.track, tracksLive.length === 1 ? (x.track || x.name) : heading) ? "" : different(x.track, x.name) || different(x.name, heading),
                          x.startedAt ? startTime(x.startedAt) : "",
                          x.viewers !== null ? watchers(x.viewers) : "",
                        ].filter(Boolean).join(" · ")}
                      </p>
                      {tracksLive.length === 1 && (
                        <p className="tvg-live-solo-note">Streaming live from {x.name}'s YouTube channel. Free for every member.</p>
                      )}
                      <AlertBell kind="track" targetId={x.id} label={x.name}>Alert me</AlertBell>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === "live" && !entriesSource && !(status?.upcoming?.startsAt || (status?.state === "upcoming" && status.startsAt)) && (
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
        <header className="tvg-section-head tvg-replays-head">
          <span className="tvg-num" aria-hidden="true"><ReplayIcon /></span>
          <h2 id="tvg-replays-title">Replays</h2>
          {yt && <span className="tvg-chip is-yt">YouTube</span>}
          <p className="tvg-replays-intro">
            {yt
              ? `Race cards and replays from ${yt === "all" ? "the tracks' own YouTube channels" : channelName(yt)}. They play in the ${TV_NAME} screen above.`
              : "Recent races with full results and video."}
          </p>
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
                <button type="button" className="tvg-btn" onClick={closeFinder}>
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

      {open && (
        <ReplayDialog
          replay={open}
          query={q}
          onClose={() => setOpen(null)}
          onHorse={(horseName) => {
            setOpen(null);
            setFinderHorse({ name: horseName });
          }}
        />
      )}
      {finderHorse ? (
        <HorseDialog
          name={finderHorse.name}
          code="gallops"
          card={finderHorse.card}
          onClose={() => setFinderHorse(null)}
          onRace={(where) => {
            setFinderHorse(null);
            setFinderRace(where);
          }}
        />
      ) : null}
      {finderRace ? (
        <RaceDialog
          where={finderRace}
          onClose={() => setFinderRace(null)}
          onStats={() => setFinderRace(null)}
          onHorse={(horse) => {
            setFinderRace(null);
            setFinderHorse({ name: horse.name, card: horse.card });
          }}
        />
      ) : null}
    </div>
  );
}

function LiveThumb({ videoId, eyebrow, heading }: { videoId?: string; eyebrow: string; heading: string }) {
  const id = videoId && isVideoId(videoId) ? videoId : "";
  const [quality, setQuality] = useState<"max" | "hq" | "poster">(id ? "max" : "poster");
  useEffect(() => {
    setQuality(id ? "max" : "poster");
  }, [id]);
  if (!id || quality === "poster") {
    return (
      <span className="tvg-brand-poster">
        <small>{eyebrow || "Live on Stayblz TV"}</small>
        <strong>{heading}</strong>
        <b>STAYBLZ.</b>
      </span>
    );
  }
  return (
    <img
      className="tvg-live-thumb"
      src={quality === "max" ? thumbnailMaxUrl(id) : thumbnailUrl(id)}
      alt=""
      crossOrigin="anonymous"
      onError={() => setQuality((current) => (current === "max" ? "hq" : "poster"))}
      onLoad={(event) => {
        if (!isYoutubePlaceholderFrame(event.currentTarget)) return;
        setQuality((current) => (current === "max" ? "hq" : "poster"));
      }}
    />
  );
}

/** Scale a thumbnail so baked-in black side bars fall outside the player. */
function cropLetterbox(img: HTMLImageElement) {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) return;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const darkCol = (x: number) => {
      let dark = 0;
      let samples = 0;
      for (let y = 0; y < height; y += 4) {
        const i = (y * width + x) * 4;
        samples += 1;
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 48) dark += 1;
      }
      return dark > samples * 0.92;
    };
    let left = 0;
    let right = width - 1;
    while (left < width && darkCol(left)) left += 1;
    while (right > left && darkCol(right)) right -= 1;
    const content = right - left + 1;
    if ((left < 8 && width - 1 - right < 8) || content < width * 0.7) return;
    const scale = width / content;
    img.style.width = `${scale * 100}%`;
    img.style.height = `${scale * 100}%`;
    img.style.left = `${((width / 2 - (left + content / 2)) / width) * scale * 100}%`;
    img.style.top = `${-((scale - 1) * 50)}%`;
    img.style.right = "auto";
    img.style.bottom = "auto";
  } catch {
    // A thumbnail the canvas cannot read stays uncropped.
  }
}

function LivePoster({ videoId }: { videoId?: string | null }) {
  const [ready, setReady] = useState(false);
  const [quality, setQuality] = useState<"max" | "hq" | "none">(videoId && isVideoId(videoId) ? "max" : "none");
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!String(event.origin).includes("youtube")) return;
      let data: { event?: string; info?: number | { playerState?: number } } | null = null;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      const state = typeof data?.info === "number" ? data.info : data?.info?.playerState;
      if (data?.event === "onStateChange" && (state === 1 || state === 3)) setReady(true);
      if (data?.event === "infoDelivery" && (state === 1 || state === 3)) setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  if (ready) return null;
  return (
    <div
      className="tvg-live-poster"
      aria-hidden="true"
    >
      {quality !== "none" && videoId ? (
        <img
          className="tvg-live-thumb"
          src={quality === "max" ? thumbnailMaxUrl(videoId) : thumbnailUrl(videoId)}
          alt=""
          crossOrigin="anonymous"
          onError={() => setQuality((current) => (current === "max" ? "hq" : "none"))}
          onLoad={(event) => cropLetterbox(event.currentTarget)}
        />
      ) : null}
      <span className="tvg-play"><PlayIcon /></span>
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
      <TilePreview
        youtubeId={v.id}
        title={v.heading}
        detail={channel}
        duration={playing ? "Now playing" : videoLength(v.durationSec) || ""}
        label={`Watch replay: ${v.heading}, ${broadcastDate(v)}`}
        onPlay={onWatch}
        top={(
          <>
            <span className="tvg-chip tvg-chip-channel">{channel}</span>
            {v.kind === "card" && <span className="tvg-chip is-grade">Full card</span>}
            {v.kind === "race" && <span className="tvg-chip">Race replay</span>}
            {v.kind === "preview" && <span className="tvg-chip">Preview</span>}
          </>
        )}
      />
      <div className="tvg-card-body">
        <div className="tvg-card-title">
          <h3>{v.heading}</h3>
          {v.races !== null && <span className="tvg-race-no">{v.races} races</span>}
        </div>
        <p className="tvg-meta">
          {broadcastDate(v)} · <span className="tvg-nowrap">YouTube</span>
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
function WatchingPanel({ video: v, channel, backLabel, onBack }: { video: YouTubeVideo; channel: string; backLabel: string; onBack: () => void }) {
  const views = viewCount(v.views);
  return (
    <>
      <div className="tvg-side-head">
        <span className="tvg-label">Now playing</span>
        <span className="tvg-chip is-replay">Replay</span>
      </div>
      <h2 className="tvg-now">{v.heading}</h2>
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
          <a href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer">Open on YouTube</a> · {v.title}
        </p>
        <button type="button" className="tvg-btn tvg-btn-primary" onClick={onBack}>
          {backLabel}
        </button>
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
        {videoLength(r.duration) && <span className="tvg-duration" aria-hidden="true">{videoLength(r.duration)}</span>}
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

function ReplayDialog({ replay: r, query, onClose, onHorse }: { replay: Replay; query: string; onClose: () => void; onHorse: (name: string) => void }) {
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
                      <th scope="row">
                        <button type="button" className="tvg-horse-open" onClick={() => onHorse(x.horse)}>
                          {x.horse}
                        </button>
                      </th>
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