import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api";
import { fmtDay } from "../appTime";
import { formatPostTime } from "../share/postTime";
import StayblzBriefLoader from "../ai/StayblzBriefLoader";
import { askPaidFeature, billingMethodsHref, paidFeatureBlock } from "../components/billing/PaidFeature";
import {
  careerStartCount,
  enteredRaces,
  finishCompact,
  finishSpoken,
  isTrackCondition,
  openUpcoming,
  parseHorseHistory,
  pastRaces,
  raceHasResult,
  raceTypeLabel,
  timeFigLabel,
  tripLabel,
  type HorseHistory,
  type HorseHistoryRace,
  type HorsePhoto,
} from "../share/horseHistory";
import { loadRaceChart } from "../share/horseChart";
import type { RaceChart } from "../share/horseChartParse";
import { displayDistance } from "../share/horseDisplay";
import "../ai/ai.css";

const PREVIEW_RACES = 10;

export function HorseHeaderPhoto({
  name,
  initials,
  photo,
}: {
  name: string;
  initials: string;
  photo: HorsePhoto | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = photo?.url && failed !== photo.url ? photo.url : "";
  return (
    <span className={`ph-photo${src ? " has-photo" : ""}`}>
      {src ? (
        <img src={src} alt={name} onError={() => setFailed(src)} />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
      {src && photo && (photo.credit || photo.sourceUrl) ? <PhotoCredit photo={photo} /> : null}
    </span>
  );
}

function PhotoCredit({ photo }: { photo: HorsePhoto }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const label = photo.credit || "Photo credit";

  useLayoutEffect(() => {
    if (!open) return;
    const button = root.current?.querySelector("button");
    if (!button) return;
    const placePopover = () => {
      const rect = button.getBoundingClientRect();
      const width = Math.min(260, window.innerWidth - 16);
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const height = 72;
      let top = rect.top - height - 6;
      if (top < 8) top = Math.min(rect.bottom + 6, window.innerHeight - height - 8);
      setPlace({ top, left, width });
    };
    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    return () => {
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className="ph-credit" ref={root}>
      <button
        type="button"
        className="ph-credit-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">ⓘ</span>
      </button>
      {open && place ? (
        <div className="ph-credit-pop" role="dialog" aria-label="Photo credit" style={{ top: place.top, left: place.left, width: place.width }}>
          <p>
            {photo.credit || "Photo credit"}
            {photo.sourceUrl ? (
              <>
                {" · "}
                <a href={photo.sourceUrl} target="_blank" rel="noreferrer">Source</a>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export default function PublicHorseHistory({
  history,
  loading,
  card,
  backfill,
  historyPage = false,
  horseName = "",
  code = null,
  signedIn = false,
  refreshing = false,
}: {
  history: HorseHistory | null;
  loading: boolean;
  card?: { distance?: string | null; track?: string | null; raceDate?: string | null; raceNumber?: number | null; jockey?: string | null; trainer?: string | null; post?: string | null } | null;
  backfill?: {
    code: string;
    name: string;
    returnTo: string;
    signedIn: boolean;
    onUpdated: (history: HorseHistory) => void;
  } | null;
  historyPage?: boolean;
  horseName?: string;
  code?: "gallops" | "harness" | null;
  signedIn?: boolean;
  refreshing?: boolean;
}) {
  const titleId = useId();
  const playerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [playing, setPlaying] = useState<string | null>(null);
  const [chartRaceId, setChartRaceId] = useState<string | null>(null);
  const [chart, setChart] = useState<RaceChart | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [backfillNotice, setBackfillNotice] = useState("");
  const [backfillError, setBackfillError] = useState("");
  const races = [...pastRaces(history)].sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.raceNumber ?? 0) - (a.raceNumber ?? 0));
  const startCount = careerStartCount(history);
  const visible = showAll ? races : races.slice(0, PREVIEW_RACES);
  const entered = enteredRaces(history);
  const upcoming = openUpcoming(history);
  const cardOpen = Boolean(card?.raceNumber) && !raceHasResult(history, card?.raceDate, card?.track, card?.raceNumber ?? null);
  const playingRace = visible.find((race) => race.id === playing) ?? races.find((race) => race.id === playing) ?? null;
  const showBackfill = Boolean(backfill && history?.canBackfillWithWeb);
  const backfillLabel = "Search full career";
  const storedHistoryVisible = races.length > 0 || !!upcoming || entered.length > 0;
  const backgroundRefresh = refreshing || !!history?.historyRefreshing || !!history?.profileRefreshing || !!history?.profile?.refreshing;

  useEffect(() => {
    if (!playing) return;
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [playing]);

  useEffect(() => {
    setChartRaceId(null);
    setChart(null);
    setChartLoading(false);
  }, [horseName, code]);

  useEffect(() => {
    if (!chartRaceId) return;
    if (races.some((race) => race.id === chartRaceId)) return;
    setChartRaceId(null);
    setChart(null);
    setChartLoading(false);
  }, [chartRaceId, races]);

  async function openChart(race: HorseHistoryRace) {
    if (!historyPage) return;
    if (chartRaceId === race.id) {
      setChartRaceId(null);
      setChart(null);
      return;
    }
    setChartRaceId(race.id);
    setChart(null);
    setChartLoading(true);
    const controller = new AbortController();
    try {
      const next = await loadRaceChart({
        code: code || "gallops",
        name: horseName,
        race,
        signedIn,
        signal: controller.signal,
      });
      setChart(next);
    } catch {
      setChart(null);
    } finally {
      setChartLoading(false);
    }
  }

  async function runBackfill() {
    if (!backfill || backfillBusy) return;
    if (!backfill.signedIn) {
      navigate(`/login?returnTo=${encodeURIComponent(backfill.returnTo)}`, {
        state: { destination: backfill.returnTo, intent: "search this horse's full career" },
      });
      return;
    }
    setBackfillBusy(true);
    setBackfillError("");
    setBackfillNotice("");
    const before = pastRaces(history).length;
    const postLookup = () =>
      api.post<unknown>(
        "/api/public/racing-horses/history/backfill",
        { code: backfill.code, name: backfill.name, returnTo: backfill.returnTo },
        { timeoutMs: 90_000 },
      );
    const applyResult = (body: unknown) => {
      const parsed = parseHorseHistory(body);
      if (!parsed) {
        setBackfillError("The career search finished, but the updated races could not be read. Try again.");
        return;
      }
      backfill.onUpdated(parsed);
      if (pastRaces(parsed).length <= before) {
        setBackfillNotice("No additional public starts were found for this horse.");
      }
    };
    try {
      let body: unknown;
      try {
        body = await postLookup();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          navigate(`/login?returnTo=${encodeURIComponent(backfill.returnTo)}`, {
            state: { destination: backfill.returnTo, intent: "search this horse's full career" },
          });
          return;
        }
        if (error instanceof ApiError && error.status === 402 && error.code === "PAYMENT_METHOD_REQUIRED") {
          navigate(billingMethodsHref(backfill.returnTo, "horse_web_lookup"));
          return;
        }
        const blocked = paidFeatureBlock(error);
        if (!(blocked && error instanceof ApiError && error.code === "FEATURE_CONSENT_REQUIRED")) throw error;
        const approved = await askPaidFeature(blocked.feature, true);
        if (!approved) return;
        body = await postLookup();
      }
      applyResult(body);
    } catch (error) {
      if (error instanceof ApiError && error.status === 402 && error.code === "PAYMENT_METHOD_REQUIRED") {
        navigate(billingMethodsHref(backfill.returnTo, "horse_web_lookup"));
        return;
      }
      setBackfillError(error instanceof Error ? error.message : "The career search could not finish. Try again.");
    } finally {
      setBackfillBusy(false);
    }
  }

  return (
    <section className="ph-card gx-glass ph-history" aria-labelledby={titleId}>
      <header className="ph-history-head">
        <p className="ph-kicker">Race record</p>
        <h2 id={titleId}>Race history</h2>
        {races.length ? <p className="ph-history-count ph-num">{startCount} {startCount === 1 ? "start" : "starts"}</p> : null}
        {showBackfill ? (
          backfill?.signedIn ? (
            <button type="button" className="ph-quiet ph-backfill" onClick={() => void runBackfill()} disabled={backfillBusy}>
              {backfillBusy ? "Searching public career records…" : backfillLabel}
            </button>
          ) : (
            <Link
              className="ph-quiet ph-backfill"
              to={`/login?returnTo=${encodeURIComponent(backfill?.returnTo ?? "")}`}
              state={{ destination: backfill?.returnTo, intent: "search this horse's full career" }}
            >
              {backfillLabel}
            </Link>
          )
        ) : null}
      </header>
      {loading && !storedHistoryVisible && !(historyPage && races.length > 0) ? (
        historyPage ? (
          <StayblzBriefLoader compact steps={["Loading full career history…"]} compactLabel="Loading full career history…" />
        ) : (
          <p className="ph-quiet-note" role="status">Checking stored races…</p>
        )
      ) : null}
      {backfillBusy ? <p className="ph-quiet-note" role="status">Searching public career records…</p> : null}
      {backfillNotice ? <p className="ph-quiet-note" role="status">{backfillNotice}</p> : null}
      {backfillError ? <p className="ph-follow-error" role="alert">{backfillError}</p> : null}
      {!loading && backgroundRefresh && storedHistoryVisible ? (
        <p className="ph-updating">Updating…</p>
      ) : null}
      {!historyPage && backgroundRefresh && !storedHistoryVisible && !loading ? (
        <p className="ph-refresh-pill" role="status">Loading full career history…</p>
      ) : null}
      {upcoming ? <UpcomingEntry entry={upcoming} /> : null}
      {!upcoming && entered[0] ? (
        <UpcomingEntry
          entry={{
            status: "Entered",
            date: entered[0].date,
            track: entered[0].track,
            raceNumber: entered[0].raceNumber,
            distance: entered[0].distance,
            surface: entered[0].surface,
            post: "",
            jockey: entered[0].jockey,
            trainer: entered[0].trainer,
          }}
        />
      ) : null}
      {!upcoming && !entered[0] && cardOpen && card ? (
        <UpcomingEntry
          entry={{
            status: "Entered",
            date: card.raceDate || "",
            track: card.track || "",
            raceNumber: card.raceNumber ?? null,
            distance: card.distance || "",
            surface: "",
            post: card.post || "",
            jockey: card.jockey || "",
            trainer: card.trainer || "",
          }}
        />
      ) : null}
      {!loading && races.length === 0 && !upcoming && !entered[0] && !cardOpen ? (
        <p className="ph-quiet-note">No past races on file yet.</p>
      ) : null}
      {visible.length ? (
        <>
          <div className="ph-rh-table-wrap">
            <table className="ph-rh-table">
              <thead>
                <tr>
                  <th scope="col">Track</th>
                  <th scope="col">Date</th>
                  <th scope="col">Race</th>
                  <th scope="col">Race Type</th>
                  <th scope="col">Finish</th>
                  <th scope="col">Time / Fig</th>
                  <th scope="col">Chart</th>
                  <th scope="col">Video</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((race) => (
                  <RaceTableRow
                    key={race.id}
                    race={race}
                    playing={playing === race.id}
                    historyPage={historyPage}
                    chartOpen={chartRaceId === race.id}
                    chart={chartRaceId === race.id ? chart : null}
                    chartLoading={chartRaceId === race.id && chartLoading}
                    onChart={() => void openChart(race)}
                    onToggle={() => setPlaying((current) => (current === race.id ? null : race.id))}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <ol className="ph-rh-cards">
            {visible.map((race) => (
              <RaceCard
                key={race.id}
                race={race}
                playing={playing === race.id}
                historyPage={historyPage}
                chartOpen={chartRaceId === race.id}
                chart={chartRaceId === race.id ? chart : null}
                chartLoading={chartRaceId === race.id && chartLoading}
                onChart={() => void openChart(race)}
                onToggle={() => setPlaying((current) => (current === race.id ? null : race.id))}
              />
            ))}
          </ol>
        </>
      ) : null}
      {races.length > PREVIEW_RACES ? (
        <button type="button" className="ph-quiet ph-rh-more" onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Show fewer" : `Show all ${races.length} races`}
        </button>
      ) : null}
      {playingRace?.video ? (
        <div className="ph-player" ref={playerRef}>
          <iframe
            src={playingRace.video.embedUrl}
            title={playingRace.video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
          <button type="button" className="ph-quiet ph-video-close" onClick={() => setPlaying(null)}>
            Close video
          </button>
        </div>
      ) : null}
    </section>
  );
}

function UpcomingEntry({ entry }: { entry: NonNullable<HorseHistory["upcoming"]> }) {
  const bits = [
    entry.date ? dayLabel(entry.date) : "",
    entry.track,
    entry.raceNumber != null ? `Race ${entry.raceNumber}` : "",
    entry.distance ? `Distance ${displayDistance(entry.distance)}` : "",
    surfaceLabel(entry.surface),
    postLabel(entry.post, entry.track),
    entry.jockey ? `Jockey ${entry.jockey}` : "",
    entry.trainer ? `Trainer ${entry.trainer}` : "",
  ].filter(Boolean);
  return (
    <article className="ph-entry-now">
      <span className={`ph-pill${entry.status === "Scratched" ? " is-scratch" : ""}`}>{entry.status}</span>
      <p>
        {bits.map((bit, index) => (
          <span key={bit}>
            {index ? " · " : ""}
            <span className={/^Race |^Distance /.test(bit) ? "ph-nowrap" : undefined}>{bit}</span>
          </span>
        ))}
      </p>
    </article>
  );
}

function RaceTableRow({
  race,
  playing,
  historyPage,
  chartOpen,
  chart,
  chartLoading,
  onChart,
  onToggle,
}: {
  race: HorseHistoryRace;
  playing: boolean;
  historyPage: boolean;
  chartOpen: boolean;
  chart: RaceChart | null;
  chartLoading: boolean;
  onChart: () => void;
  onToggle: () => void;
}) {
  const trip = tripLabel(race, compactDistance(race.distance));
  const details = [race.jockey, race.odds ? `Odds ${race.odds}` : "", race.purse, race.claimingPrice ? `Claim ${race.claimingPrice}` : ""].filter(Boolean);
  const finish = historyPage ? finishSpoken(race) : finishCompact(race);
  const timeFig = timeFigLabel(race);
  return (
    <>
      <tr className={`${race.status === "scratched" ? "is-scratch" : ""}${race.finish === 1 ? " is-win" : ""}`.trim() || undefined}>
        <td>
          <span className="ph-rh-track">{race.track || "—"}</span>
          {details.length ? <small>{details.join(" · ")}</small> : null}
        </td>
        <td className="ph-num ph-rh-nowrap">{race.date ? compactDay(race.date) : "—"}</td>
        <td className="ph-num ph-rh-nowrap">{race.raceNumber != null ? race.raceNumber : "—"}</td>
        <td>
          <span>{raceTypeLabel(race) || "—"}</span>
          {trip || race.breed ? <small>{[trip, race.breed].filter(Boolean).join(" · ")}</small> : null}
        </td>
        <td className={historyPage ? undefined : "ph-rh-nowrap"}>
          <FinishMark race={race} label={finish} spoken={historyPage} />
        </td>
        <td className="ph-num ph-rh-nowrap">{timeFig || "—"}</td>
        <td>
          <ChartLink race={race} historyPage={historyPage} open={chartOpen} onOpen={onChart} />
        </td>
        <td>
          <VideoAction race={race} playing={playing} onToggle={onToggle} compact />
        </td>
      </tr>
      {historyPage && chartOpen ? (
        <tr className="ph-rh-chart-row">
          <td colSpan={8}>
            <RaceChartPanel race={race} chart={chart} loading={chartLoading} onClose={onChart} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function RaceCard({
  race,
  playing,
  historyPage,
  chartOpen,
  chart,
  chartLoading,
  onChart,
  onToggle,
}: {
  race: HorseHistoryRace;
  playing: boolean;
  historyPage: boolean;
  chartOpen: boolean;
  chart: RaceChart | null;
  chartLoading: boolean;
  onChart: () => void;
  onToggle: () => void;
}) {
  const trip = tripLabel(race, compactDistance(race.distance));
  const finish = historyPage ? finishSpoken(race) : finishCompact(race);
  const timeFig = timeFigLabel(race);
  return (
    <li className={`ph-rh-card${race.finish === 1 ? " is-win" : ""}`}>
      <div className="ph-rh-card-top">
        <strong>{race.track || "Track not on file"}</strong>
        {historyPage ? null : <FinishMark race={race} label={finish} />}
      </div>
      {historyPage && finish ? <FinishMark race={race} label={finish} spoken /> : null}
      <p className="ph-rh-card-when ph-num">
        {[race.date ? compactDay(race.date) : "", race.raceNumber != null ? `Race ${race.raceNumber}` : ""].filter(Boolean).join(" · ") || "Date not on file"}
      </p>
      <p className="ph-rh-card-type">
        {[raceTypeLabel(race), trip, race.breed].filter(Boolean).join(" · ") || "—"}
      </p>
      <p className="ph-rh-card-fig ph-num">{timeFig ? `Time / Fig ${timeFig}` : "Time / Fig —"}</p>
      {race.jockey ? <p className="ph-rh-card-jock">Jockey {race.jockey}</p> : null}
      {race.odds || race.purse || race.claimingPrice ? (
        <p className="ph-rh-card-jock ph-num">
          {[race.odds ? `Odds ${race.odds}` : "", race.purse ? `Purse ${race.purse}` : "", race.claimingPrice ? `Claim ${race.claimingPrice}` : ""].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <div className="ph-rh-card-actions">
        <ChartLink race={race} labeled historyPage={historyPage} open={chartOpen} onOpen={onChart} />
        <VideoAction race={race} playing={playing} onToggle={onToggle} />
      </div>
      {historyPage && chartOpen ? <RaceChartPanel race={race} chart={chart} loading={chartLoading} onClose={onChart} /> : null}
    </li>
  );
}

function FinishMark({ race, label, spoken = false }: { race: HorseHistoryRace; label: string; spoken?: boolean }) {
  const place = race.finish;
  const win = place === 1 ? " is-win" : "";
  const podium = place === 1 || place === 2 || place === 3 ? ` is-p${place}` : "";
  return <span className={`ph-rh-finish ph-num${podium}${win}${spoken ? " is-spoken" : ""}`}>{label || "—"}</span>;
}

function ChartLink({
  race,
  labeled = false,
  historyPage = false,
  open = false,
  onOpen,
}: {
  race: HorseHistoryRace;
  labeled?: boolean;
  historyPage?: boolean;
  open?: boolean;
  onOpen?: () => void;
}) {
  const label = `Chart for ${race.track || "race"}${race.raceNumber != null ? ` race ${race.raceNumber}` : ""}`;
  if (historyPage) {
    if (race.status === "entered") return labeled ? null : <span className="ph-rh-empty">—</span>;
    return (
      <button
        type="button"
        className={`ph-rh-icon${labeled ? " is-label" : ""}`}
        aria-expanded={open}
        aria-label={label}
        onClick={onOpen}
      >
        <ChartIcon />
        {labeled ? <span>{open ? "Hide chart" : "Chart"}</span> : null}
      </button>
    );
  }
  if (!race.chartUrl) return labeled ? null : <span className="ph-rh-empty">—</span>;
  return (
    <a
      className={`ph-rh-icon${labeled ? " is-label" : ""}`}
      href={race.chartUrl}
      target="_blank" rel="noopener noreferrer"
      aria-label={label}
    >
      <ChartIcon />
      {labeled ? <span>Chart</span> : null}
    </a>
  );
}

function RaceChartPanel({
  race,
  chart,
  loading,
  onClose,
}: {
  race: HorseHistoryRace;
  chart: RaceChart | null;
  loading: boolean;
  onClose: () => void;
}) {
  const title = [race.track || chart?.track, race.raceNumber != null ? `Race ${race.raceNumber}` : "", race.date ? compactDay(race.date) : ""]
    .filter(Boolean)
    .join(" · ");
  const facts = [
    chart?.raceClass || race.raceClass,
    chart?.distance ? displayDistance(chart.distance) : displayDistance(race.distance),
    chart?.surface || race.surface,
    chart?.condition || race.condition,
    (chart?.finalTime || chart?.winnerTime || race.finalTime || race.winnerTime) ? `Time ${chart?.finalTime || chart?.winnerTime || race.finalTime || race.winnerTime}` : "",
  ].filter(Boolean);
  return (
    <section className="ph-chart gx-glass" aria-label={`Chart for ${title || "this race"}`}>
      <header className="ph-chart-head">
        <div>
          <p className="ph-kicker">Race chart</p>
          <h3>{title || "Race chart"}</h3>
          {facts.length ? <p className="ph-chart-facts">{facts.join(" · ")}</p> : null}
        </div>
        <button type="button" className="ph-quiet ph-chart-close" onClick={onClose}>
          Close chart
        </button>
      </header>
      {loading ? <StayblzBriefLoader compact steps={["Loading race chart…"]} compactLabel="Loading race chart…" /> : null}
      {!loading && chart?.runners.length ? (
        <ol className="ph-chart-order">
          {chart.runners.map((runner, index) => (
            <li key={`${runner.finish ?? "x"}-${runner.name}-${index}`} className={runner.finish === 1 ? "is-win" : undefined}>
              <span className="ph-chart-fin ph-num">{runner.finish ?? "—"}</span>
              <span>
                <strong>{runner.name}</strong>
                <small>
                  {[runner.margin, runner.odds ? `Odds ${runner.odds}` : "", runner.jockey ? `Jockey ${runner.jockey}` : "", runner.time].filter(Boolean).join(" · ") || "Details not on file"}
                </small>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {!loading && !chart?.runners.length ? <p className="ph-quiet-note">Chart details are not on file for this race yet.</p> : null}
    </section>
  );
}

function VideoAction({
  race,
  playing,
  onToggle,
  compact = false,
}: {
  race: HorseHistoryRace;
  playing: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  if (race.video) {
    return (
      <button
        type="button"
        className={`ph-rh-icon${compact ? "" : " is-label"}`}
        onClick={onToggle}
        aria-pressed={playing}
        aria-label={`Play ${race.video.badge}`}
      >
        <PlayIcon />
        {compact ? null : <span>{playing ? "Close" : "Replay"}</span>}
      </button>
    );
  }
  if (race.replayUrl) {
    return (
      <a
        className={`ph-rh-icon${compact ? "" : " is-label"}`}
        href={race.replayUrl}
        target="_blank" rel="noopener noreferrer"
        aria-label={`Replay for ${race.track || "race"}${race.raceNumber != null ? ` race ${race.raceNumber}` : ""}`}
      >
        <PlayIcon />
        {compact ? null : <span>Replay</span>}
      </a>
    );
  }
  return compact ? <span className="ph-rh-empty">—</span> : null;
}

function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="currentColor" d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 1.5V9h4.5L14 4.5zM8 12h8v1.5H8V12zm0 3.5h8V17H8v-1.5z" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="currentColor" d="M8 6.8v10.4L18 12 8 6.8z" />
    </svg>
  );
}

function compactDistance(value: string): string {
  const shown = displayDistance(value);
  return shown
    .replace(/^(\d+(?:½)?)\s*furlongs?$/i, "$1f")
    .replace(/^(\d+(?:\s+\d+\/\d+)?)\s*miles?$/i, "$1m");
}

function compactDay(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { month: "short", day: "numeric", year: "numeric" });
  return value;
}

function dayLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return value;
}

function surfaceLabel(value: string): string {
  const raw = value.trim();
  if (!raw || isTrackCondition(raw)) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function postLabel(value: string, track = ""): string {
  const formatted = formatPostTime(value, { track });
  if (!formatted) return "";
  return formatted.toLowerCase().startsWith("post") ? formatted : `Post ${formatted}`;
}
