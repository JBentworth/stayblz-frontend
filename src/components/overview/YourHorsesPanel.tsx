import { useState } from "react";
import { Link } from "react-router-dom";
import HorseShareSheet from "../../share/HorseShareSheet";
import { previewFromHorse } from "../../share/horseLinks";
import LoadNotice from "../load/LoadNotice";
import { clock } from "../stayblz-data/formfavUi";
import type { RaceWhere } from "../stayblz-data/formfavApi";
import { dateLabel } from "../racing/format";
import { RACE_HORSES_PATH, todayIso } from "../virtual/api";
import { finishOf, ordinal, shiftIso, useRaceWatch, watchHref, type WatchHorse, type WatchList } from "./raceWatch";
import { watchWindowRecord } from "./watchRecord";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

type Filter = "all" | "entered" | "tracked" | "mine";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "entered", label: "Entered" },
  { key: "tracked", label: "Tracked" },
  { key: "mine", label: "My horses" },
];
const isMine = (h: WatchHorse) => h.lists.some((l) => l.kind === "owned");
const isTracked = (h: WatchHorse) => h.lists.some((l) => l.kind !== "owned");
const FINISH_LABEL = { win: "Won", place: "Placed", out: "Unplaced" } as const;
/** One row on the dashboard. The rest open from View all. */
const VISIBLE_CAP = 6;
const COLLAPSE_KEY = "stayblz.dashboard.horses.collapsed";

const listLabel = (l: WatchList) =>
  l.kind === "owned" ? (l.role === "lead" ? "My horse" : "Co-owned") : l.kind === "personal" ? "My list" : `Team · ${l.stableName}`;

/**
 * Dashboard → Your horses: horses in your Virtual Stayblz (your list and your stables) that follow race data, and your
 * own horses (Account → My horses). Entered ones come first; the latest result is coloured green (won), gold (2nd or
 * 3rd) or grey (unplaced), with "New" for results in the last two days.
 */
export default function YourHorsesPanel({
  version,
  query,
  onRace,
}: {
  version: number;
  query: string;
  onRace: (where: RaceWhere) => void;
}) {
  const { data, error, loading, retry, buildingTimedOut } = useRaceWatch(version);
  const [filter, setFilter] = useState<Filter>("all");
  const [share, setShare] = useState<WatchHorse | null>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const all = data?.horses ?? [];
  const mineCount = all.filter(isMine).length;
  const matches = (h: WatchHorse) =>
    !query ||
    [h.name, h.race?.nextEntry?.track, h.race?.lastStart?.track, h.race?.trainer, ...h.lists.map(listLabel)].some((v) =>
      v?.toLocaleLowerCase().includes(query),
    );
  const pass = (h: WatchHorse, f: Filter) =>
    f === "all" ? true : f === "entered" ? !!h.race?.nextEntry : f === "tracked" ? isTracked(h) : isMine(h);
  const searched = all.filter(matches);
  const shown = searched.filter((h) => pass(h, filter));
  const visible = shown.slice(0, VISIBLE_CAP);
  const today = todayIso();
  const recentFrom = shiftIso(today, -2);
  const windowFrom = shiftIso(today, -30);
  const toggleCollapsed = () =>
    setCollapsed((on) => {
      const next = !on;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* storage blocked: the choice still lasts for this visit */
      }
      return next;
    });

  if (!data || (error && !all.length)) return <LoadNotice loading={loading && !data} error={error} hasData={false} loadingText="Loading your horses…" onRetry={retry} />;
  if (!all.length)
    return (
      <div className="gd-empty gd-yh-empty">
        <p>No horses to show yet. Track US &amp; Canada racing horses in Virtual Stayblz, or link your own horses to race data.</p>
        <div className="gd-yh-empty-links">
          <Link className="gd-btn" to={RACE_HORSES_PATH}>
            Find racing horses
          </Link>
          <Link className="gd-btn gd-btn-ghost" to="/account/horses">
            My horses
          </Link>
        </div>
      </div>
    );

  return (
    <div className="gd-yh">
      <LoadNotice loading={loading} error={error} hasData loadingText="Loading your horses…" onRetry={retry} />
      <div className="gd-yh-headbar">
        <p className="gd-yh-count">
          <strong>{all.length.toLocaleString("en-US")}</strong> racing {all.length === 1 ? "horse" : "horses"}
          {" · "}
          <Link to="/account/horses">
            {mineCount.toLocaleString("en-US")} of your {mineCount === 1 ? "horse" : "horses"}
          </Link>
          {shown.length > VISIBLE_CAP ? ` · showing ${VISIBLE_CAP}` : ""}
        </p>
        <Link to="/my-racing?tab=virtual">View all</Link>
        <button type="button" className="gd-link-btn" aria-expanded={!collapsed} onClick={toggleCollapsed}>
          {collapsed ? "Show horses" : "Hide horses"}
        </button>
      </div>
      {!collapsed && <div className="gd-panel-toolbar">
        <div className="gd-seg" role="group" aria-label="Show horses">
          {FILTERS.map((f) => (
            <button type="button" key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label} <span className="gd-seg-count">{searched.filter((h) => pass(h, f.key)).length}</span>
            </button>
          ))}
        </div>
        {error && (
          <span role="status">
            Couldn't refresh.{" "}
            <button type="button" className="gd-link-btn" onClick={retry}>
              Retry
            </button>
          </span>
        )}
        {buildingTimedOut ? (
          <span role="alert">
            Race data is taking too long to load.{" "}
            <button type="button" className="gd-link-btn" onClick={retry}>
              Retry
            </button>
          </span>
        ) : data?.building && !error ? (
          <span role="status">Race data is still loading…</span>
        ) : null}
      </div>}
      {!collapsed && shown.length ? (
        <ul className="gd-yh-list gd-yh-scroll">
          {visible.map((h) => {
            const last = h.race?.lastStart ?? null;
            const next = h.race?.nextEntry ?? null;
            const finish = finishOf(last?.position);
            const lastDay = isoDay(last?.date);
            const isNew = !!lastDay && lastDay >= recentFrom;
            const lastInWindow = !!lastDay && lastDay >= windowFrom && lastDay <= today;
            const showLastYear = !!lastDay && lastDay.slice(0, 4) !== today.slice(0, 4);
            const lastWhere: RaceWhere | null =
              last && last.raceNumber && last.code && last.country
                ? { date: last.date, code: last.code, tz: last.timezone ?? "America/New_York", track: last.slug, race: last.raceNumber, country: last.country }
                : null;
            const nextWhere: RaceWhere | null =
              next && next.raceNumber
                ? { date: next.date, code: next.code, tz: next.timezone, track: next.slug, race: next.raceNumber, country: next.country }
                : null;
            return (
              <li key={h.key} className={`gd-yh-row${finish ? ` is-${finish}` : ""}`} data-finish={finish ?? "none"}>
                <span className={`gd-yh-dot${finish ? ` is-${finish}` : ""}`} aria-hidden="true" />
                <div className="gd-yh-main">
                  <div className="gd-yh-head">
                    <Link className="gd-yh-name" to={watchHref(h)}>
                      {h.name}
                    </Link>
                    <HorsePedigreeLine horse={h} />
                    <button type="button" className="gd-yh-share" aria-label={`Share ${h.name}`} onClick={() => setShare(h)}>
                      <ShareGlyph />
                    </button>
                    {next && <span className="gd-tag gd-tag-entered">Entered</span>}
                    {isNew && finish && <span className="gd-tag gd-tag-new">New</span>}
                  </div>
                  <div className="gd-yh-lists">
                    {h.lists.map((l) => (
                      <span key={`${l.kind}${l.id}`} className="gd-yh-list-chip">
                        {listLabel(l)}
                      </span>
                    ))}
                  </div>
                  {next && (
                    <p className="gd-yh-line">
                      <b>Next:</b>{" "}
                      {nextWhere ? (
                        <button type="button" className="gd-link-btn" onClick={() => onRace(nextWhere)}>
                          {raceText(next.date, next.startTime, next.track, next.raceNumber)}
                        </button>
                      ) : (
                        raceText(next.date, next.startTime, next.track, next.raceNumber)
                      )}
                    </p>
                  )}
                  {last && (
                    <p className="gd-yh-line">
                      <b className={finish ? `gd-yh-finish is-${finish}` : undefined}>
                        {finish ? `${FINISH_LABEL[finish]} · ` : ""}
                        {last.position ? ordinal(last.position) : "Ran"}
                        {last.fieldSize ? ` of ${last.fieldSize}` : ""}
                      </b>{" "}
                      {lastWhere ? (
                        <button type="button" className="gd-link-btn" onClick={() => onRace(lastWhere)}>
                          {raceText(last.date, null, last.track, last.raceNumber ?? null, showLastYear)}
                        </button>
                      ) : (
                        raceText(last.date, null, last.track, last.raceNumber ?? null, showLastYear)
                      )}
                    </p>
                  )}
                  {!h.linked && (
                    <p className="gd-yh-line gd-yh-muted">
                      Not linked to race data.{" "}
                      <Link to={`/account/horses?edit=${h.lists[0]?.id ?? ""}`}>Link it</Link>
                    </p>
                  )}
                  {h.race?.fromHistory && !lastInWindow && <p className="gd-yh-line gd-yh-muted">No runs in the last 30 days (last run from Stayblz history).</p>}
                  {h.linked && !h.race && <p className="gd-yh-line gd-yh-muted">No US or Canada runs since Stayblz started keeping results.</p>}
                </div>
                {h.race && (
                  <div className="gd-yh-side">
                    <span className="gd-yh-record" title="Starts – wins – top three, last 30 days">
                      {(() => {
                        const record = watchWindowRecord(h, windowFrom, today);
                        return `${record.starts}–${record.wins}–${record.places}`;
                      })()}
                    </span>
                    {h.race.recent.length > 0 && (
                      <span className="gd-yh-recent" aria-label={`Recent finishes: ${h.race.recent.map((r) => (r.position ? ordinal(r.position) : "—")).join(", ")}`}>
                        {h.race.recent.map((r, i) => (
                          <span key={i} className={`gd-yh-pip${finishOf(r.position) ? ` is-${finishOf(r.position)}` : ""}`} title={`${r.position ? ordinal(r.position) : "—"} · ${r.date}`}>
                            {r.position ?? "–"}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : collapsed ? null : (
        <p className="gd-empty" role="status">
          {query ? "None of your horses match your search." : filter === "entered" ? "None of your horses are entered right now." : "No horses here."}
        </p>
      )}
      {!collapsed && (
        <p className="gd-footnote">
          Won, placed, and unplaced use the accent, gold, and grey marks. Race data: US &amp; Canada, last 30 days and the next 2.
        </p>
      )}
      {share && (
        <HorseShareSheet
          horse={previewFromHorse({
            name: share.name,
            trainer: share.race?.trainer,
            communityHorseId: share.lists.find((list) => list.kind === "owned")?.id ?? null,
            source: share.lists.some((list) => list.kind === "owned") ? "community" : share.raceData ? "formfav" : "manual",
            formfav: share.raceData,
            starts: share.race?.starts,
            wins: share.race?.wins,
            places: share.race?.places,
            logCount: share.race?.recent.length,
          })}
          campaign="dashboard_horse"
          onClose={() => setShare(null)}
        />
      )}
    </div>
  );
}

function ShareGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" />
    </svg>
  );
}

function isoDay(value: string | null | undefined) {
  const day = (value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

function raceText(date: string, start: string | null, track: string | null, race: number | null, showYear = false) {
  const time = clock(start);
  const label = dateLabel(isoDay(date) || date, "short");
  return [showYear ? label : label.replace(/,? \d{4}$/, ""), time, [track, race ? `R${race}` : null].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
}
