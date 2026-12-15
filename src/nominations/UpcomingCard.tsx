import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { nominationsApi, type ScheduleItem } from "./api";
import { dayLabel, horseLabel, inWindow, moneyCents } from "./format";
import "./nominations.css";

/** The next few deadlines, on the overview and on My horses. Hidden when the flag is off. */
export default function UpcomingCard() {
  const flags = useFeatures();
  const [items, setItems] = useState<ScheduleItem[] | null>(null);

  useEffect(() => {
    if (!flags.nominationsCalendar) return;
    let live = true;
    nominationsApi
      .mySchedule("month")
      .then((rows) => {
        if (!live) return;
        const soon = rows
          .filter((item) => inWindow(item.dueOn, "month", item.paymentStatus) || inWindow(item.dueOn, "week", item.paymentStatus))
          .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))
          .slice(0, 3);
        setItems(soon);
      })
      .catch(() => {
        if (live) setItems([]);
      });
    return () => {
      live = false;
    };
  }, [flags.nominationsCalendar]);

  if (!flags.nominationsCalendar) return null;

  return (
    <section className="nom nom-upcoming gx-glass" aria-labelledby="nom-upcoming-title">
      <div className="nom-upcoming-head">
        <h2 id="nom-upcoming-title">Upcoming deadlines</h2>
        <Link className="nom-link" to="/nominations">
          My schedule
        </Link>
      </div>
      {items === null ? (
        <p className="nom-wait" role="status">
          Loading deadlines…
        </p>
      ) : items.length === 0 ? (
        <p className="nom-lead">Deadlines for your horses, foals, and expected foals will gather here once a race is pointed.</p>
      ) : (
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
      )}
    </section>
  );
}
