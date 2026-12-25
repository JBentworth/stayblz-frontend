import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import LoadNotice from "../components/load/LoadNotice";
import { useTimedLoad } from "../components/load/useTimedLoad";
import { nominationsApi, type ScheduleItem } from "./api";
import { dedupeScheduleItems } from "./calendarDedupe";
import { dayLabel, horseLabel, inWindow, moneyCents } from "./format";
import "./nominations.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

function soonest(rows: ScheduleItem[]) {
  return dedupeScheduleItems(rows)
    .filter((item) => inWindow(item.dueOn, "month", item.paymentStatus) || inWindow(item.dueOn, "week", item.paymentStatus))
    .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))
    .slice(0, 3);
}

/** The next few deadlines, on the overview and on My horses. Hidden when the flag is off. */
export default function UpcomingCard({ number }: { number?: string }) {
  const flags = useFeatures();
  const load = useTimedLoad(
    flags.nominationsCalendar ? "overview-deadlines" : "",
    (signal) => nominationsApi.mySchedule("month", signal, true).then(soonest),
    [flags.nominationsCalendar],
  );
  const items = load.data;

  if (!flags.nominationsCalendar) return null;

  return (
    <section className="nom nom-upcoming gx-glass" aria-labelledby="nom-upcoming-title">
      <div className="nom-upcoming-head">
        {number ? <span className="gd-num" aria-hidden="true">{number}</span> : null}
        <h2 id="nom-upcoming-title">Upcoming deadlines</h2>
        <Link className="nom-link" to="/nominations">
          My schedule
        </Link>
      </div>
      <LoadNotice loading={load.loading} error={load.error} hasData={!!items} loadingText="Loading deadlines…" onRetry={load.retry} />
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
              <HorsePedigreeLine horse={item} />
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
