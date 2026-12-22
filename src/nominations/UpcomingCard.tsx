import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import LoadNotice from "../components/load/LoadNotice";
import { useSilentRetry } from "../components/load/useSilentRetry";
import { useTimedLoad } from "../components/load/useTimedLoad";
import { nominationsApi, type ScheduleItem } from "./api";
import { dedupeScheduleItems } from "./calendarDedupe";
import { dayLabel, horseLabel, inWindow, moneyCents } from "./format";
import "./nominations.css";

function soonest(rows: ScheduleItem[]) {
  return dedupeScheduleItems(rows)
    .filter((item) => inWindow(item.dueOn, "month", item.paymentStatus) || inWindow(item.dueOn, "week", item.paymentStatus))
    .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))
    .slice(0, 3);
}

/** The next few deadlines, on the overview and on My horses. Hidden when the flag is off. */
export default function UpcomingCard({ quiet = false }: { quiet?: boolean }) {
  const flags = useFeatures();
  const load = useTimedLoad(
    flags.nominationsCalendar ? "overview-deadlines" : "",
    (signal) => nominationsApi.mySchedule("month", signal).then(soonest),
    [flags.nominationsCalendar],
  );
  const items = load.data;
  useSilentRetry(quiet && !!load.error && !items, load.retry);

  if (!flags.nominationsCalendar) return null;
  if (quiet && !items) return null;

  return (
    <section className="nom nom-upcoming gx-glass" aria-labelledby="nom-upcoming-title">
      <div className="nom-upcoming-head">
        <h2 id="nom-upcoming-title">Upcoming deadlines</h2>
        <Link className="nom-link" to="/nominations">
          My schedule
        </Link>
      </div>
      {quiet ? null : <LoadNotice loading={load.loading} error={load.error} hasData={!!items} loadingText="Loading deadlines…" onRetry={load.retry} />}
      {items && items.length === 0 && !load.loading && !load.error ? (
        <>
          <p className="nom-lead">No nomination deadlines are listed for your horses yet. Open the shop to see published stakes.</p>
          <Link className="nom-btn nom-btn-quiet" to="/nominations?tab=shop">
            Nominations shop
          </Link>
        </>
      ) : items && items.length > 0 ? (
        <ul className="nom-upcoming-list">
          {items.map((item) => (
            <li key={`${item.horseId}-${item.deadlineId}`}>
              <strong>{horseLabel(item)}</strong>
              <span>
                {item.raceName} · {dayLabel(item.dueOn)} · {moneyCents(item.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
