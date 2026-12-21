import { useEffect, useMemo, useState } from "react";
import AiLaunch from "../../ai/AiLaunch";
import { todayISO } from "../racing/format";
import { formFav, type IndexCode, type Meeting, type RaceDetail, type RaceWhere } from "../stayblz-data/formfavApi";
import { RaceDialog } from "../stayblz-data/formfavDialogs";
import { HorseDialog, type HorseCardFacts } from "../stayblz-data/FormFavLists";
import { RaceMoneyPills } from "../stayblz-data/RaceMoneyPills";
import { clock } from "../stayblz-data/formfavUi";
import { usDistance } from "../stayblz-data/usDistance";
import { morningLineLabel, readRunnerCard } from "../stayblz-data/runnerSheet";
import { defaultRaceNumber, tracksMatch } from "../../tv/liveBroadcasts";
import SaddleTowel from "../SaddleTowel";
import "../stayblz-data/stayblz-data.css";
import "./today-card.css";

const CODES = ["gallops", "harness", "greyhounds"] as const;
const ZONES = ["America/New_York", "America/Los_Angeles"] as const;
const COUNTRIES = ["us", "ca"] as const;

function meetingMatches(meeting: Meeting, track: string) {
  return tracksMatch(track, meeting.track) || tracksMatch(track, (meeting.slug ?? "").replace(/-/g, " "));
}

function meetingKey(meeting: Meeting) {
  return `${meeting.date}|${meeting.raceCode}|${meeting.slug ?? meeting.track ?? ""}`;
}

/** Prefer the meeting that is racing now, then the one whose next race is soonest. */
function racingRank(meeting: Meeting, now = Date.now()) {
  const times = meeting.races
    .map((race) => (race.startTime ? Date.parse(race.startTime) : NaN))
    .filter((at) => Number.isFinite(at))
    .sort((a, b) => a - b);
  if (!times.length) return { live: 1, distance: Number.POSITIVE_INFINITY };
  const current = [...times].reverse().find((at) => at <= now && now - at <= 20 * 60_000);
  if (current != null) return { live: 0, distance: now - current };
  const next = times.find((at) => at >= now);
  if (next != null) return { live: 1, distance: next - now };
  return { live: 1, distance: now - times[times.length - 1]! + 86_400_000 };
}

function pickRacingMeeting(meetings: Meeting[]) {
  return [...meetings].sort((a, b) => {
    const left = racingRank(a);
    const right = racingRank(b);
    return left.live - right.live || left.distance - right.distance || b.races.length - a.races.length;
  })[0] ?? null;
}

function raceWhere(meeting: Meeting, race: number): RaceWhere | null {
  if (!meeting.slug) return null;
  return {
    date: meeting.date,
    code: meeting.raceCode,
    tz: meeting.timezone,
    track: meeting.slug,
    race,
    country: meeting.country ?? "us",
  };
}

function pedigree(sire: string | null, dam: string | null) {
  if (sire && dam) return `${sire} × ${dam}`;
  return sire || dam || "";
}

/** Today's Entries & Results card for the live track. Hidden when that track has no meeting on file. */
export default function TodayCard({ track, name, title }: { track: string; name?: string | null; title?: string | null }) {
  const day = todayISO();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [meetingId, setMeetingId] = useState<string | null>(null);
  const [raceNo, setRaceNo] = useState<number | null>(null);
  const [detail, setDetail] = useState<RaceDetail | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [openRace, setOpenRace] = useState(false);
  const [horse, setHorse] = useState<{ name: string; code: IndexCode; card?: HorseCardFacts } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const labels = [track, name].map((value) => (value ?? "").trim()).filter(Boolean);
    setMeetings([]);
    setMeetingId(null);
    setRaceNo(null);
    setDetail(null);
    formFav
      .meetings({ from: day, to: day, codes: [...CODES], zones: [...ZONES], countries: [...COUNTRIES] }, controller.signal)
      .then((body) => {
        if (controller.signal.aborted) return;
        const hits = (body.meetings ?? []).filter(
          (row) => row.date === day && row.races.length > 0 && labels.some((label) => meetingMatches(row, label)),
        );
        const unique = hits.filter((row, index) => hits.findIndex((other) => meetingKey(other) === meetingKey(row)) === index);
        const picked = pickRacingMeeting(unique);
        setMeetings(unique);
        setMeetingId(picked ? meetingKey(picked) : null);
        setRaceNo(picked ? defaultRaceNumber(picked.races) : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMeetings([]);
          setMeetingId(null);
        }
      });
    return () => controller.abort();
  }, [day, track, name]);

  const meeting = meetings.find((row) => meetingKey(row) === meetingId) ?? null;
  const selected = meeting?.races.find((race) => race.number === raceNo) ?? null;
  const where = meeting && raceNo != null ? raceWhere(meeting, raceNo) : null;
  const horseCode: IndexCode | null = meeting?.raceCode === "gallops" || meeting?.raceCode === "harness" ? meeting.raceCode : null;

  useEffect(() => {
    if (!where) {
      setDetail(null);
      return;
    }
    let live = true;
    setDetail(null);
    setDetailError(false);
    formFav
      .race(where)
      .then((body) => {
        if (live) setDetail(body);
      })
      .catch(() => {
        if (live) setDetailError(true);
      });
    return () => {
      live = false;
    };
  }, [where?.date, where?.track, where?.race, where?.code, where?.country, where?.tz]);

  const runners = detail?.form?.runners ?? [];
  const heading = selected?.name || detail?.form?.raceName || (raceNo != null ? `Race ${raceNo}` : "Today's card");
  const post = clock(selected?.startTime ?? detail?.form?.startTime ?? null);
  const distance = usDistance(selected?.distance ?? detail?.form?.distance ?? null);
  const conditions = [selected?.raceClass || detail?.form?.raceClass, detail?.form?.condition].filter(Boolean);
  const raceButtons = useMemo(() => (meeting?.races ?? []).filter((race) => race.number != null), [meeting]);
  const openHorse = (name: string, facts?: HorseCardFacts) => {
    if (!horseCode || !name.trim()) return;
    setHorse({ name: name.trim(), code: horseCode, card: facts });
  };
  const factsFor = (runnerName: string): HorseCardFacts | undefined => {
    const raw = runners.find((runner) => (readRunnerCard(runner).name || runner.name || "").trim() === runnerName.trim());
    if (!raw) return undefined;
    const card = readRunnerCard(raw);
    return {
      sire: card.sire || raw.sire,
      dam: card.dam || raw.dam,
      damSire: card.damSire,
      jockey: card.jockey || raw.jockey,
      trainer: card.trainer || raw.trainer,
      owner: card.owner,
      breeder: card.breeder,
      age: card.age,
      sex: card.sex,
      form: card.form || raw.form,
      morningLine: card.odds,
      post: detail?.form?.startTime ?? selected?.startTime ?? null,
      distance: detail?.form?.distance ?? selected?.distance ?? null,
      track: meeting?.track ?? null,
      raceDate: detail?.form?.date || meeting?.date || null,
      raceNumber: raceNo,
      slug: meeting?.slug ?? null,
      country: meeting?.country ?? null,
      timezone: meeting?.timezone ?? null,
      code: horseCode,
    };
  };

  if (!meeting || !selected || raceNo == null) return null;

  return (
    <section className="tvg-today gx-glass" aria-labelledby="tvg-today-title">
      <header className="tvg-today-head">
        <p className="tvg-label">Today's card</p>
        <h2 id="tvg-today-title">{meeting.track ?? track}</h2>
        {title ? <p className="tvg-today-live">{title}</p> : null}
      </header>

      {meetings.length > 1 ? (
        <div className="tvg-today-tracks" role="tablist" aria-label="Tracks racing on this broadcast">
          {meetings.map((row) => {
            const id = meetingKey(row);
            const label = row.track || row.slug || "Track";
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === meetingId}
                className={id === meetingId ? "is-on" : undefined}
                onClick={() => {
                  setMeetingId(id);
                  setRaceNo(defaultRaceNumber(row.races));
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="tvg-today-races" role="tablist" aria-label="Races on today's card">
        {raceButtons.map((race) => (
          <button
            key={race.number}
            type="button"
            role="tab"
            aria-selected={race.number === raceNo}
            className={race.number === raceNo ? "is-on" : undefined}
            onClick={() => setRaceNo(race.number)}
          >
            R{race.number}
          </button>
        ))}
      </div>

      <div className="tvg-today-race">
        <strong>{heading}</strong>
        <p className="tvg-today-meta sd-num">
          {[post, distance, ...conditions].filter(Boolean).join(" · ")}
        </p>
        <RaceMoneyPills race={detail?.form ?? selected} />
      </div>

      <ol className="tvg-today-runners">
        {runners.length
          ? runners.map((runner, index) => {
              const card = readRunnerCard(runner);
              const name = card.name || runner.name;
              const line = pedigree(card.sire || runner.sire, card.dam || runner.dam);
              const connections = [card.jockey || runner.jockey, card.trainer || runner.trainer].filter(Boolean).join(" · ");
              const ml = morningLineLabel(card.odds);
              const form = card.form || runner.form;
              return (
                <li key={`${card.number ?? runner.number ?? index}-${name ?? "runner"}`} className={runner.scratched ? "is-out" : undefined}>
                  <SaddleTowel program={card.number ?? runner.number} />
                  <div className="tvg-today-horse">
                    {name && horseCode ? (
                      <button
                        type="button"
                        className="tvg-today-name"
                        onClick={() =>
                          openHorse(name, factsFor(name))
                        }
                      >
                        {name}
                      </button>
                    ) : (
                      <strong>{name ?? "—"}</strong>
                    )}
                    {line ? <small>{line}</small> : null}
                    {connections ? <small>{connections}</small> : null}
                    <small className="sd-num">{[ml !== "—" ? `ML ${ml}` : "", form ? `Form ${form}` : ""].filter(Boolean).join(" · ")}</small>
                    {card.badges.filter((badge) => badge.label).length ? (
                      <span className="tvg-today-tags">
                        {card.badges
                          .filter((badge) => badge.label)
                          .map((badge) => (
                            <span key={badge.label!} className="sd-pill">
                              {badge.label}
                            </span>
                          ))}
                      </span>
                    ) : null}
                    {runner.scratched ? <span className="sd-pill is-off">Scratched</span> : null}
                  </div>
                </li>
              );
            })
          : (
            <li className="tvg-today-empty">
              {detailError ? "This race card is not available right now." : "Loading runners…"}
            </li>
          )}
      </ol>

      <div className="tvg-today-actions">
        {where ? (
          <button type="button" className="tvg-btn" onClick={() => setOpenRace(true)}>
            Race detail
          </button>
        ) : null}
        {meeting.track && raceNo >= 1 ? (
          <AiLaunch
            tool="race-briefing"
            label="AI Race Briefing"
            prefill={{
              race: selected.name ?? "",
              raceNumber: String(raceNo),
              track: meeting.track,
              date: meeting.date,
              distance: selected.distance ?? "",
              raceClass: selected.raceClass ?? "",
              source: "stayblz-tv",
            }}
          />
        ) : null}
      </div>

      {openRace && where ? (
        <RaceDialog
          where={where}
          onClose={() => setOpenRace(false)}
          onStats={() => setOpenRace(false)}
          onHorse={(next) => {
            setOpenRace(false);
            openHorse(next.name, next.card ?? factsFor(next.name));
          }}
        />
      ) : null}
      {horse ? (
        <HorseDialog
          name={horse.name}
          code={horse.code}
          card={horse.card}
          onClose={() => setHorse(null)}
          onRace={() => {
            setHorse(null);
            setOpenRace(true);
          }}
        />
      ) : null}
    </section>
  );
}
