import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFeatureGate, useFeatures } from "../features/flags";
import StakeWindowToggle from "./StakeWindowToggle";
import { readStakeWindow, rowWindow, type StakeWindow } from "./stakeWindow";
import { ApiError, nominationsApi, type ScheduleItem } from "./api";
import { dayLabel, horseLabel, inWindow, isPaid, moneyCents, todayIso } from "./format";
import { displayHorseName } from "./horseName";
import { loadMonth, loadSchedule, loadScheduleBrowse, peekSchedule } from "./scheduleCache";
import MonthBoard, { type CalItem } from "./MonthBoard";
import StakesDirectory from "./StakesDirectory";
import { thumbForTrack } from "./trackMedia";
import { NomEmpty, NomSkeleton, OfficialFormLink, PayActions } from "./ui";
import { prefetchRouteData } from "../routeDataPrefetch";
import "./nominations.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

const YourCopies = lazy(() => import("./Documents").then((m) => ({ default: m.YourCopies })));
const DeadlineReminders = lazy(() => import("./DeadlineReminders"));
const TrackDirectory = lazy(() => import("./TrackDirectory"));

type TabId = "shop" | "mine" | "calendar" | "reminders" | "tracks";
type ChipId = "soon" | "unpaid" | "trials" | "finals";

const TABS: { id: TabId; short: string; full: string }[] = [
  { id: "shop", short: "Shop", full: "Shop" },
  { id: "mine", short: "Mine", full: "My nominations" },
  { id: "calendar", short: "Calendar", full: "Calendar" },
  { id: "reminders", short: "Alerts", full: "Reminders" },
];

const CHIPS: { id: ChipId; label: string }[] = [
  { id: "soon", label: "Due soon" },
  { id: "unpaid", label: "Unpaid" },
  { id: "trials", label: "Trials" },
  { id: "finals", label: "Finals" },
];

const LEADS = [
  { day: 14, label: "14 days" },
  { day: 7, label: "7 days" },
  { day: 2, label: "2 days" },
  { day: 1, label: "1 day" },
  { day: 0, label: "Day of" },
];
const ACCOUNT_DAYS = new Set(LEADS.map((lead) => lead.day));

const REMINDER_KEY = "stayblz.nominations.reminder-ui";
let reminderLoad: Promise<unknown> | null = null;

function loadReminders() {
  if (!reminderLoad) {
    reminderLoad = nominationsApi.reminders().catch((error) => {
      reminderLoad = null;
      throw error;
    });
  }
  return reminderLoad as Promise<{ enabled: boolean; daysBefore: number[] }>;
}

type RaceRow = {
  raceId: string;
  raceName: string;
  trackName: string;
  deadlineId: string;
  label: string;
  dueOn: string | null;
  amountCents: number | null;
  status: "nominated" | "paid";
  eventKind: ScheduleItem["eventKind"];
  horseId: string;
  payeeName: string;
  paymentUrl: string | null;
  howToPay: string;
  paymentStatus: ScheduleItem["paymentStatus"];
  payable: boolean;
  closedLabel: string;
};

type HorseCardModel = {
  id: string;
  name: string;
  races: RaceRow[];
  eligible: number;
  breed?: string;
  sire?: string;
  dam?: string;
  damSire?: string;
};

type ReminderUi = { days: number[]; email: boolean; inApp: boolean; scope: string };

function legacyRedirect(params: URLSearchParams): URLSearchParams | null {
  const view = params.get("view");
  const window = params.get("window");
  if (!view && !window) return null;
  const next = new URLSearchParams(params);
  next.delete("view");
  next.delete("window");
  if (view === "stakes") next.set("tab", "shop");
  else if (window === "unpaid") {
    next.set("tab", "mine");
    next.set("chip", "unpaid");
  } else if (window === "week") {
    next.set("tab", "mine");
    next.set("chip", "soon");
  } else if (window === "month") next.set("tab", "calendar");
  else if (!next.get("tab")) next.set("tab", "shop");
  return next;
}

function hasNomination(items: ScheduleItem[]): boolean {
  return items.some((item) => {
    if (item.grouped) return item.pointed || item.eligibleHorses.some((horse) => horse.status === "nominated" || horse.status === "paid");
    return Boolean(item.horseId) && item.paymentStatus !== "not_applicable";
  });
}

function fitsFor(items: ScheduleItem[], horseId = ""): Record<string, number> {
  const races = new Map<string, Set<string>>();
  for (const item of items) {
    if (!item.raceId) continue;
    const horses = item.grouped
      ? item.eligibleHorses
      : item.horseId
        ? [{ id: item.horseId, status: "nominated" as const }]
        : [];
    for (const horse of horses) {
      if (horseId && horse.id !== horseId) continue;
      const set = races.get(item.raceId) ?? new Set<string>();
      set.add(horse.id);
      races.set(item.raceId, set);
    }
  }
  return Object.fromEntries([...races].map(([id, set]) => [id, set.size]));
}

function horseCards(items: ScheduleItem[]): HorseCardModel[] {
  const map = new Map<string, HorseCardModel>();
  const seen = new Map<string, RaceRow>();
  function slot(id: string, name: string) {
    const current = map.get(id);
    if (current) return current;
    const created: HorseCardModel = { id, name: displayHorseName(name), races: [], eligible: 0 };
    map.set(id, created);
    return created;
  }
  for (const item of items) {
    if (item.grouped) {
      for (const horse of item.eligibleHorses) {
        const card = slot(horse.id, horse.name);
        if (!card.breed && item.breed) card.breed = item.breed;
        if (horse.status === "eligible") {
          card.eligible += 1;
          continue;
        }
        const key = `${horse.id}:${item.raceId}`;
        const row: RaceRow = {
          raceId: item.raceId,
          raceName: item.raceName,
          trackName: item.trackName,
          deadlineId: item.deadlineId,
          label: item.label,
          dueOn: item.dueOn,
          amountCents: item.amountCents,
          status: horse.status,
          eventKind: item.eventKind,
          horseId: horse.id,
          payeeName: item.payeeName,
          paymentUrl: item.paymentUrl,
          howToPay: item.howToPay,
          paymentStatus: horse.status === "paid" ? "paid" : "unpaid",
          payable: item.payable,
          closedLabel: item.closedLabel,
        };
        const previous = seen.get(key);
        if (!previous || (row.dueOn && (!previous.dueOn || row.dueOn < previous.dueOn))) {
          seen.set(key, row);
        }
      }
      continue;
    }
    if (!item.horseId) continue;
    const card = slot(item.horseId, horseLabel(item));
    if (!card.breed && item.breed) card.breed = item.breed;
    const key = `${item.horseId}:${item.raceId}:${item.eventKind}`;
    seen.set(key, {
      raceId: item.raceId,
      raceName: item.raceName,
      trackName: item.trackName,
      deadlineId: item.deadlineId,
      label: item.label,
      dueOn: item.dueOn,
      amountCents: item.amountCents,
      status: isPaid(item.paymentStatus) ? "paid" : "nominated",
      eventKind: item.eventKind,
      horseId: item.horseId,
      payeeName: item.payeeName,
      paymentUrl: item.paymentUrl,
      howToPay: item.howToPay,
      paymentStatus: item.paymentStatus,
      payable: item.payable,
      closedLabel: item.closedLabel,
    });
  }
  for (const row of seen.values()) {
    map.get(row.horseId)?.races.push(row);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function matchesChip(row: RaceRow, chips: Set<string>): boolean {
  if (!chips.size) return row.eventKind === "deadline" || row.eventKind === "trial" || row.eventKind === "final";
  if (chips.has("soon") && row.dueOn && inWindow(row.dueOn, "week", row.status === "paid" ? "paid" : "unpaid")) return true;
  if (chips.has("unpaid") && row.status !== "paid") return true;
  if (chips.has("trials") && row.eventKind === "trial") return true;
  if (chips.has("finals") && row.eventKind === "final") return true;
  return false;
}

function readReminderUi(): ReminderUi {
  try {
    const raw = JSON.parse(localStorage.getItem(REMINDER_KEY) || "") as Partial<ReminderUi>;
    return {
      days: [14, 7, 1],
      email: raw.email !== false,
      inApp: raw.inApp !== false,
      scope: typeof raw.scope === "string" ? raw.scope : "all",
    };
  } catch {
    return { days: [14, 7], email: true, inApp: true, scope: "all" };
  }
}

export default function NominationsHub() {
  const { flags, ready } = useFeatureGate();
  const tabs = flags.nominationsHub ? [...TABS, { id: "tracks" as const, short: "Tracks", full: "Tracks" }] : TABS;
  const [params, setParams] = useSearchParams();
  const [schedule, setSchedule] = useState<ScheduleItem[] | null>(() => peekSchedule());
  const [seen, setSeen] = useState<Set<TabId>>(() => new Set<TabId>(["shop"]));
  const legacy = legacyRedirect(params);
  const tabParam = params.get("tab") as TabId | null;
  const tab: TabId = tabParam && tabs.some((item) => item.id === tabParam) ? tabParam : "shop";

  useEffect(() => {
    if (!ready) return;
    prefetchRouteData("/nominations");
    let breed: "quarter_horse" | "thoroughbred" = "quarter_horse";
    try {
      const stored = localStorage.getItem("stayblz.nominations.breed");
      if (stored === "thoroughbred" || stored === "quarter_horse") breed = stored;
    } catch {
      /* Shop starts with Quarter Horses. */
    }
    const upcoming = flags.stakesUpcomingPast ? ({ status: "upcoming" as const } as const) : {};
    void Promise.all([
      nominationsApi.races({ breed, limit: 100, offset: 0, ...upcoming }).catch(() => undefined),
      nominationsApi.filters(breed).catch(() => undefined),
      loadScheduleBrowse().catch(() => undefined),
    ]);
    void import("./TrackDirectory");
  }, [ready, flags.stakesUpcomingPast]);

  useEffect(() => {
    if (!ready || flags.nominationsHub || tab !== "tracks") return;
    select("shop");
  }, [ready, flags.nominationsHub, tab]);

  useEffect(() => {
    if (!legacy) return;
    setParams(legacy, { replace: true });
  }, [legacy, setParams]);

  useEffect(() => {
    if (tabParam || params.get("view") || params.get("window")) return;
    let live = true;
    loadScheduleBrowse()
      .then((rows) => {
        if (!live) return;
        setSchedule(rows);
        setParams((current) => {
          if (current.get("tab") || current.get("view") || current.get("window")) return current;
          const next = new URLSearchParams(current);
          next.set("tab", hasNomination(rows) ? "mine" : "shop");
          return next;
        }, { replace: true });
      })
      .catch(() => {
        if (!live) return;
        setParams((current) => {
          if (current.get("tab")) return current;
          const next = new URLSearchParams(current);
          next.set("tab", "shop");
          return next;
        }, { replace: true });
      });
    return () => {
      live = false;
    };
  }, [tabParam, params, setParams]);

  useEffect(() => {
    if (!tab) return;
    setSeen((current) => (current.has(tab) ? current : new Set(current).add(tab)));
  }, [tab]);

  useEffect(() => {
    if (schedule || (!params.get("horse") && params.get("fits") !== "1")) return;
    let live = true;
    loadSchedule()
      .then((rows) => {
        if (live) setSchedule(rows);
      })
      .catch(() => {
        if (live) setSchedule([]);
      });
    return () => {
      live = false;
    };
  }, [schedule, params]);

  function select(next: TabId) {
    setParams((current) => {
      const value = new URLSearchParams(current);
      value.set("tab", next);
      value.delete("view");
      value.delete("window");
      return value;
    }, { replace: true });
  }

  useEffect(() => {
    const button = document.getElementById(`nom-tab-${tab || "shop"}`);
    const list = button?.parentElement;
    if (!button || !list) return;
    const left = button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, left) });
  }, [tab]);

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((item) => item.id === tab);
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    select(next.id);
    const button = document.getElementById(`nom-tab-${next.id}`);
    button?.focus();
  }

  const horse = params.get("horse") ?? "";
  const fits = useMemo(() => fitsFor(schedule ?? [], horse), [schedule, horse]);

  return (
    <div className="nom">
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Nominations</h1>
      </header>
      <div className="nom-tabs" role="tablist" aria-label="Nominations" onKeyDown={onTabKey}>
        {tabs.map((item) => (
          <button
            key={item.id}
            id={`nom-tab-${item.id}`}
            type="button"
            role="tab"
            className="nom-chip"
            aria-label={item.full}
            aria-selected={tab === item.id}
            aria-controls={`nom-panel-${item.id}`}
            tabIndex={tab === item.id || (!tab && item.id === "shop") ? 0 : -1}
            onClick={() => select(item.id)}
          >
            <span className="nom-tab-short">{item.short}</span>
            <span className="nom-tab-full">{item.full}</span>
          </button>
        ))}
      </div>
      {seen.has("shop") ? (
        <div id="nom-panel-shop" role="tabpanel" aria-labelledby="nom-tab-shop" hidden={tab !== "shop"}>
          <Shop fits={fits} ready={schedule !== null || (!params.get("horse") && params.get("fits") !== "1")} />
        </div>
      ) : null}
      {seen.has("mine") ? (
        <div id="nom-panel-mine" role="tabpanel" aria-labelledby="nom-tab-mine" hidden={tab !== "mine"}>
          <Mine initial={schedule} onLoaded={setSchedule} />
        </div>
      ) : null}
      {seen.has("calendar") ? (
        <div id="nom-panel-calendar" role="tabpanel" aria-labelledby="nom-tab-calendar" hidden={tab !== "calendar"}>
          <CalendarPanel />
        </div>
      ) : null}
      {flags.nominationsHub && seen.has("tracks") ? (
        <div id="nom-panel-tracks" role="tabpanel" aria-labelledby="nom-tab-tracks" hidden={tab !== "tracks"}>
          <Suspense fallback={<NomSkeleton />}>
            <TrackDirectory />
          </Suspense>
        </div>
      ) : null}
      {seen.has("reminders") ? (
        <div id="nom-panel-reminders" role="tabpanel" aria-labelledby="nom-tab-reminders" hidden={tab !== "reminders"}>
          <Reminders horses={(schedule ?? peekSchedule() ?? []).length ? horseCards(schedule ?? peekSchedule() ?? []) : []} />
        </div>
      ) : null}
    </div>
  );
}

function Shop({ fits, ready }: { fits: Record<string, number>; ready: boolean }) {
  if (!ready) return <NomSkeleton />;
  return (
    <div className="nom-panel">
      <StakesDirectory fits={fits} />
    </div>
  );
}

function Mine({ initial, onLoaded }: { initial: ScheduleItem[] | null; onLoaded: (rows: ScheduleItem[]) => void }) {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<ScheduleItem[] | null>(initial);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [eligibleCounts, setEligibleCounts] = useState<Record<string, number>>({});
  const chips = new Set((params.get("chip") ?? "").split(",").filter(Boolean));
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";

  useEffect(() => {
    let live = true;
    setError("");
    loadSchedule(attempt > 0)
      .then((next) => {
        if (!live) return;
        setRows(next);
        onLoaded(next);
      })
      .catch((reason) => {
        if (!live) return;
        setError(reason instanceof ApiError ? reason.message : "Your nominations couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [attempt, onLoaded]);

  function toggle(id: ChipId) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      const set = new Set((next.get("chip") ?? "").split(",").filter(Boolean));
      if (set.has(id)) set.delete(id);
      else set.add(id);
      if (set.size) next.set("chip", [...set].join(","));
      else next.delete("chip");
      return next;
    }, { replace: true });
  }

  const cards = useMemo(() => {
    return horseCards(rows ?? [])
      .map((card) => ({
        ...card,
        eligible: eligibleCounts[card.id] ?? card.eligible,
        races: card.races.filter((race) => matchesChip(race, chips) && (!splitOn || rowWindow(race) === windowView)),
      }))
      .filter((card) => card.races.length || (!chips.size && card.eligible > 0 && (!splitOn || windowView === "upcoming")));
  }, [rows, params, splitOn, windowView, eligibleCounts]);

  useEffect(() => {
    const ids = horseCards(rows ?? []).map((card) => card.id);
    if (!ids.length) return;
    let live = true;
    void Promise.all(
      ids.map(async (id) => {
        try {
          const next = await nominationsApi.suggestions(id);
          return [id, next.eligibleCount] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((pairs) => {
      if (!live) return;
      const next: Record<string, number> = {};
      for (const [id, count] of pairs) {
        if (count != null) next[id] = count;
      }
      setEligibleCounts(next);
    });
    return () => {
      live = false;
    };
  }, [rows]);

  return (
    <div className="nom-panel">
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) =>
            setParams((current) => {
              const value = new URLSearchParams(current);
              if (next === "past") value.set("when", "past");
              else value.delete("when");
              return value;
            }, { replace: true })
          }
        />
      ) : null}
      <div className="nom-chips" role="group" aria-label="Nomination filters">
        {CHIPS.map((chip) => (
          <button key={chip.id} type="button" className="nom-chip" aria-pressed={chips.has(chip.id)} onClick={() => toggle(chip.id)}>
            {chip.label}
          </button>
        ))}
      </div>
      <NomSkeletonGate loading={rows === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {rows && !cards.length && !error ? (
        <NomEmpty
          title={chips.size ? "Nothing matches these filters" : "No nominations yet"}
          action={
            <Link className="nom-btn nom-btn-glass" to="/nominations?tab=shop">
              Browse Stakes
            </Link>
          }
        >
          Point a horse at a race, or browse Stakes.
        </NomEmpty>
      ) : (
        <ol className="nom-list">
          {cards.map((card) => (
            <li key={card.id} className="nom-card gx-glass nom-horse-card">
              <h2>{card.name}</h2>
              <HorsePedigreeLine horse={card} />
              <ul className="nom-race-rows">
                {card.races.map((race) => (
                  <RaceLine key={`${race.raceId}-${race.deadlineId}-${race.eventKind}`} race={race} horseName={card.name} />
                ))}
              </ul>
              {card.eligible > 0 ? (
                <Link className="nom-link" to={`/nominations?tab=shop&horse=${encodeURIComponent(card.id)}&horseId=${encodeURIComponent(card.id)}${card.breed === "thoroughbred" || card.breed === "quarter_horse" ? `&breed=${card.breed}` : ""}`}>
                  Eligible races ({card.eligible})
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function RaceLine({ race, horseName }: { race: RaceRow; horseName: string }) {
  const [open, setOpen] = useState(false);
  const thumb = thumbForTrack(race.trackName);
  const due = race.dueOn ? `Next due ${dayLabel(race.dueOn)}${race.amountCents != null ? ` ${moneyCents(race.amountCents)}` : ""}` : "";
  return (
    <li>
      <div className="nom-deadline-row">
        {thumb ? <img className="nom-thumb is-lg" src={thumb} alt="" width={72} height={72} /> : null}
        <div>
          <Link className="nom-link" to={`/nominations/races/${race.raceId}`}>{race.raceName}</Link>
          <p className="nom-pills">
            <span className={`nom-pill is-${race.status}`}>{race.status === "paid" ? "Paid" : "Nominated"}</span>
            {due ? <span className="nom-pill">{due}</span> : null}
          </p>
          {race.deadlineId ? (
            <button type="button" className="nom-text-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? "Hide copies and reminders" : "Copies and reminders"}
            </button>
          ) : null}
          {open && race.raceId ? (
            <Suspense fallback={null}>
              <YourCopies horseId={race.horseId} raceId={race.raceId} horseName={horseName} />
            </Suspense>
          ) : null}
          {open && race.deadlineId ? (
            <Suspense fallback={null}>
              <DeadlineReminders horseId={race.horseId} deadlineId={race.deadlineId} autoOn />
            </Suspense>
          ) : null}
          {race.status !== "paid" && race.payable !== false && !race.closedLabel ? (
            <PayActions
              raceId={race.raceId}
              horseId={race.horseId}
              deadlineId={race.deadlineId}
              payeeName={race.payeeName}
              paymentUrl={race.paymentUrl}
              howToPay={race.howToPay}
              status={race.paymentStatus}
              canMark
              glass
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}

function CalendarPanel() {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [rows, setRows] = useState<ScheduleItem[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError("");
    loadMonth(month, attempt > 0)
      .then((next) => {
        if (live) setRows(next.filter((item) => item.dueOn));
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "The calendar couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [month, attempt]);

  const visible = (rows ?? []).filter((item) => !splitOn || rowWindow(item) === windowView);
  const marks: CalItem[] = visible.map((item) => ({
    key: `${item.raceId}-${item.deadlineId}-${item.dueOn}`,
    dueOn: item.dueOn as string,
    title: item.raceName,
    detail: [item.trackName, item.label].filter(Boolean).join(" · "),
    tone: item.passed ? "passed" : isPaid(item.paymentStatus) ? "paid" : "unpaid",
    kind: item.eventKind,
    thumb: thumbForTrack(item.trackName),
    source: item,
  }));

  return (
    <div className="nom-panel">
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) =>
            setParams((current) => {
              const value = new URLSearchParams(current);
              if (next === "past") value.set("when", "past");
              else value.delete("when");
              return value;
            }, { replace: true })
          }
        />
      ) : null}
      <NomSkeletonGate loading={rows === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {rows ? (
        <MonthBoard
          dots
          month={month}
          onMonth={setMonth}
          items={marks}
          dayPanel={(day, list) =>
            list.length ? (
              <div className="nom-day-list">
                <h2>{dayLabel(day)}</h2>
                <ol className="nom-list">
                  {list.map((item) =>
                    item.source ? <DayDeadline key={item.key} item={item.source} thumb={item.thumb} /> : null,
                  )}
                </ol>
              </div>
            ) : (
              <NomEmpty
                title="Nothing on the calendar yet"
                action={<Link className="nom-btn nom-btn-glass" to="/nominations?tab=shop">Browse Stakes</Link>}
              >
                Point a horse at a race, or browse Stakes.
              </NomEmpty>
            )
          }
        />
      ) : null}
    </div>
  );
}

function horseStatusLine(status: ScheduleItem["eligibleHorses"][number]["status"]): string {
  if (status === "paid") return "Paid";
  if (status === "nominated") return "Nominated";
  return "eligible · not nominated";
}

function HorseRows({ horses }: { horses: ScheduleItem["eligibleHorses"] }) {
  const [more, setMore] = useState(false);
  const counts = new Map<string, number>();
  for (const horse of horses) counts.set(horse.status, (counts.get(horse.status) ?? 0) + 1);
  const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "eligible";
  const shown = more ? horses : horses.slice(0, 3);
  const rest = horses.length - shown.length;
  return (
    <div className="nom-horse-rows">
      <p className="nom-meta">{horses.length} {horseStatusLine(usual as "eligible" | "nominated" | "paid")}</p>
      <ul>
        {shown.map((horse) => (
          <li key={`${horse.id}-${horse.name}`}>
            <span className="nom-horse-name">{displayHorseName(horse.name, horse)}</span>
            <HorsePedigreeLine horse={horse} />
            {horse.status !== usual ? <span className={`nom-pill is-${horse.status}`}>{horse.status === "paid" ? "Paid" : horse.status === "nominated" ? "Nominated" : "Eligible"}</span> : null}
          </li>
        ))}
      </ul>
      {rest > 0 ? (
        <button type="button" className="nom-more-link" onClick={() => setMore(true)}>+{rest} more</button>
      ) : null}
    </div>
  );
}

function DayDeadline({ item, thumb }: { item: ScheduleItem; thumb?: string }) {
  const { nominationPay } = useFeatures();
  const count = item.horseCount || item.eligibleHorses.length;
  const amount = item.amountCents != null ? moneyCents(item.amountCents) : "";
  return (
    <li className={`nom-card gx-glass nom-deadline${item.passed ? " is-passed" : ""}`}>
      <div className="nom-deadline-row">
        {thumb ? <img className="nom-thumb" src={thumb} alt="" width={44} height={44} /> : null}
        <div className="nom-card-main">
          <h3>{item.raceName || "Race"}</h3>
          <p className="nom-meta">{[item.trackName, item.label, amount].filter(Boolean).join(" · ")}</p>
          {count > 0 ? <HorseRows horses={item.eligibleHorses} /> : null}
          {item.payable === false || item.closedLabel ? (
            <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${item.raceId}`}>View details</Link>
          ) : item.seedOnly ? (
            item.formUrl ? <OfficialFormLink url={item.formUrl} /> : <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${item.raceId}`}>Open the race</Link>
          ) : nominationPay && !item.passed ? (
            <Link className="nom-btn nom-btn-glass" to={`/nominations/races/${item.raceId}/pay?deadline=${item.deadlineId}`}>
              Nominate & pay
            </Link>
          ) : (
            <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${item.raceId}`}>Open the race</Link>
          )}
        </div>
      </div>
    </li>
  );
}

function Reminders({ horses }: { horses: HorseCardModel[] }) {
  const [ui, setUi] = useState<ReminderUi>(() => readReminderUi());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    loadReminders()
      .then((prefs) => {
        if (!live) return;
        const days = (prefs.enabled ? prefs.daysBefore : []).filter((day) => ACCOUNT_DAYS.has(day));
        setUi((current) => ({ ...current, days }));
        setReady(true);
      })
      .catch((reason) => {
        if (!live) return;
        setError(reason instanceof ApiError ? reason.message : "Reminders couldn't be loaded.");
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  function toggleDay(day: number) {
    setSaved(false);
    setUi((current) => {
      const days = current.days.includes(day) ? current.days.filter((item) => item !== day) : [...current.days, day];
      return { ...current, days };
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    const phone = { email: ui.email, inApp: ui.inApp, scope: ui.scope };
    localStorage.setItem(REMINDER_KEY, JSON.stringify(phone));
    const daysBefore = [...ui.days].filter((day) => ACCOUNT_DAYS.has(day)).sort((a, b) => b - a);
    try {
      await nominationsApi.saveReminders({
        enabled: daysBefore.length > 0,
        daysBefore: daysBefore.length ? daysBefore : [14, 7, 1],
        remindTrainers: false,
      });
      reminderLoad = null;
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Reminders couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nom-panel nom-remind-guide">
      <h2>Reminders</h2>
      <p className="nom-lead">A note before a payment is due. Nothing is sent before 9 AM Mountain Time.</p>
      {!ready && !error ? <NomSkeleton rows={2} /> : null}
      {ready ? (
      <>
      <fieldset className="nom-field">
        <legend>Who</legend>
        <div className="nom-chips nom-who" role="group" aria-label="Who is reminded">
          <button type="button" className="nom-chip" aria-pressed={ui.scope === "all"} onClick={() => setUi((current) => ({ ...current, scope: "all" }))}>
            All horses
          </button>
          {horses.map((horse) => (
            <button
              key={horse.id}
              type="button"
              className="nom-chip"
              aria-pressed={ui.scope === horse.id}
              onClick={() => setUi((current) => ({ ...current, scope: horse.id }))}
            >
              {displayHorseName(horse.name, horse)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="nom-field">
        <legend>When</legend>
        <div className="nom-chips" role="group" aria-label="Lead time">
          {LEADS.map((lead) => (
            <button key={lead.day} type="button" className="nom-chip" aria-pressed={ui.days.includes(lead.day)} onClick={() => toggleDay(lead.day)}>
              {lead.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="nom-field">
        <legend>How</legend>
        <div className="nom-chips" role="group" aria-label="Channels">
          <button type="button" className="nom-chip" aria-pressed={ui.email} onClick={() => setUi((current) => ({ ...current, email: !current.email }))}>
            Email
          </button>
          <button type="button" className="nom-chip" aria-pressed={ui.inApp} onClick={() => setUi((current) => ({ ...current, inApp: !current.inApp }))}>
            In the app
          </button>
          <button type="button" className="nom-chip" disabled>
            Push · when the app is out
          </button>
        </div>
      </fieldset>
      {error ? <p className="nom-error" role="alert">{error} <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void save()}>Try again</button></p> : null}
      <button type="button" className="nom-btn nom-btn-glass" onClick={() => void save()} disabled={busy}>
        {busy ? "Saving…" : saved ? "Saved" : "Save reminders"}
      </button>
      </>
      ) : null}
    </div>
  );
}

function NomSkeletonGate({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
  if (error) {
    return (
      <p className="nom-error" role="alert">
        {error}{" "}
        <button type="button" className="nom-btn nom-btn-quiet" onClick={onRetry}>Try again</button>
      </p>
    );
  }
  if (loading) return <NomSkeleton />;
  return null;
}
