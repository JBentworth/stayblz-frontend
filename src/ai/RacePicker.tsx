import { useEffect, useState } from "react";
import { shiftDate, todayISO } from "../components/racing/format";
import { formFav, type Meeting } from "../components/stayblz-data/formfavApi";
import { CODES, COUNTRIES, MAX_DAYS, MAX_SPAN, ZONES } from "../components/stayblz-data/formfavUi";

export type RaceChoice = Record<string, string>;

function upcomingEnd(day: string) {
  return [shiftDate(day, MAX_DAYS), shiftDate(day, MAX_SPAN - 1)].sort()[0];
}

export default function RacePicker({ onPick }: { onPick: (choice: RaceChoice) => void }) {
  const [phase, setPhase] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [partial, setPartial] = useState(false);

  useEffect(() => {
    const today = todayISO();
    const controller = new AbortController();
    formFav
      .meetings(
        {
          from: today,
          to: upcomingEnd(today),
          codes: CODES.map((item) => item.value),
          zones: ZONES.map((item) => item.value),
          countries: COUNTRIES.map((item) => item.value),
        },
        controller.signal,
      )
      .then((list) => {
        if (controller.signal.aborted) return;
        const rows = list?.meetings ?? [];
        const usable = rows.some((meeting) => meeting.track && meeting.races.some((race) => race.number != null && race.number >= 1 && race.number <= 99));
        setMeetings(rows);
        setPartial(Boolean(list?.partial));
        setPhase(usable ? "ready" : "empty");
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhase("error");
      });
    return () => controller.abort();
  }, []);

  if (phase === "loading") return <p className="ai-status" role="status">Looking up published races…</p>;
  if (phase === "error") return <p className="ai-status" role="status">Published races couldn't be loaded. Nothing was briefed.</p>;
  if (phase === "empty") return <p className="ai-status" role="status">No meetings are published for these days. Nothing was briefed.</p>;

  return (
    <>
      {partial ? <p className="ai-status">Some meetings could not be loaded, so this list may be short.</p> : null}
      <div className="ai-race-list" aria-label="Published races">
      {meetings.map((meeting) =>
        meeting.races.map((race) => {
          if (!meeting.track || race.number == null || race.number < 1 || race.number > 99) return null;
          const label = `${meeting.track}, race ${race.number}${race.name ? `, ${race.name}` : ""}, ${meeting.date}`;
          return (
            <button
              key={`${meeting.date}-${meeting.slug}-${meeting.raceCode}-${race.number}`}
              type="button"
              className="ai-race"
              aria-label={label}
              onClick={() =>
                onPick({
                  race: race.name ?? "",
                  raceNumber: String(race.number),
                  track: meeting.track ?? "",
                  date: meeting.date,
                  distance: race.distance ?? "",
                  raceClass: race.raceClass ?? "",
                  runners: race.runners != null ? String(race.runners) : "",
                })
              }
            >
              <span className="ai-micro">{meeting.date}</span>
              <span>{meeting.track} · Race {race.number}</span>
              {race.name ? <span>{race.name}</span> : null}
            </button>
          );
        }),
      )}
      </div>
    </>
  );
}
