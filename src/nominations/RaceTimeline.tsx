import { useEffect, useState } from "react";
import { nominationsApi, type DeadlineFact, type TimelineStep } from "./api";
import { calendarDay, dayLabel, eventGroup, eventLabel, timelineWithToday, todayIso } from "./format";

/** Vertical race timeline. Today is marked. Earlier steps are dimmed. */
export default function RaceTimeline({ raceId, deadlines }: { raceId: string; deadlines: DeadlineFact[] }) {
  const [steps, setSteps] = useState<TimelineStep[] | null>(null);

  useEffect(() => {
    let live = true;
    nominationsApi
      .raceTimeline(raceId)
      .then((rows) => {
        if (live) setSteps(rows);
      })
      .catch(() => {
        if (live) setSteps([]);
      });
    return () => {
      live = false;
    };
  }, [raceId]);

  const today = todayIso();
  const shown: TimelineStep[] =
    steps && steps.length
      ? steps
      : deadlines
          .filter((item) => item.dueOn || item.label)
          .map((item) => ({
            id: item.id || item.label,
            kind: item.eventKind,
            label: item.label,
            on: item.dueOn,
            note: "",
          }));

  if (!shown.length && steps === null) return null;
  const rows = timelineWithToday(shown, today);

  return (
    <section className="nom-card gx-glass nom-timeline" aria-labelledby="nom-timeline">
      <h2 id="nom-timeline">Timeline</h2>
      {shown.length ? (
        <ol>
          {rows.map((row) => {
            if (row.marker === "today") {
              return (
                <li key="today" className="is-today-mark">
                  Today · {dayLabel(today)}
                </li>
              );
            }
            const step = row.step;
            const on = calendarDay(step.on);
            const past = Boolean(on && on < today);
            return (
              <li key={step.id} className={past ? "is-past" : undefined}>
                <span className={`nom-badge is-${eventGroup(step.kind)}`}>{eventLabel(step.kind)}</span>
                <strong>{step.label}</strong>
                <span>{on ? dayLabel(on) : "Date not stated"}</span>
                {step.note ? <span className="nom-meta">{step.note}</span> : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="nom-lead">Dates for nomination, trials, and the final will line up here.</p>
      )}
    </section>
  );
}
