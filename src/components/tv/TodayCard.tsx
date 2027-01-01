import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AiLaunch from "../../ai/AiLaunch";
import { todayISO } from "../racing/format";
import { formFav, type IndexCode, type Meeting, type RaceDetail, type RaceWhere } from "../stayblz-data/formfavApi";
import { RaceDialog } from "../stayblz-data/formfavDialogs";
import { type HorseCardFacts } from "../stayblz-data/FormFavLists";
import { horseSharePath } from "../../share/horseProfile";
import { RaceMoneyPills } from "../stayblz-data/RaceMoneyPills";
import { clock } from "../stayblz-data/formfavUi";
import { usDistance } from "../stayblz-data/usDistance";
import { morningLineLabel, readRunnerCard } from "../stayblz-data/runnerSheet";
import { defaultRaceNumber, pickTodayMeeting } from "../../tv/liveBroadcasts";
import SaddleTowel from "../SaddleTowel";
import "../stayblz-data/stayblz-data.css";
import "./today-card.css";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

const CODES = ["gallops", "harness", "greyhounds"] as const;
const ZONES = ["America/New_York", "America/Los_Angeles"] as const;
const COUNTRIES = ["us", "ca"] as const;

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

function meetingKey(meeting: Meeting | null) {
  if (!meeting) return "";
  return `${meeting.date}|${meeting.slug ?? ""}|${meeting.raceCode}|${meeting.track ?? ""}`;
}

/** Today's Entries & Results card for the live track. Hidden when that track has no meeting on file. */
export default function TodayCard({ track, title }: { track: string; title?: string | null }) {
  const day = todayISO();
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [racePick, setRacePick] = useState<{ key: string; raceNo: number | null }>({ key: "", raceNo: null });
  const [detail, setDetail] = useState<RaceDetail | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [openRace, setOpenRace] = useState(false);
  const navigate = useNavigate();
  const loadGen = useRef(0);

  // Load today's meetings once and keep them in memory. Switching live streams re-picks
  // from this list. A stale or cancelled load must not wipe a card that already arrived.
  useEffect(() => {
    const mine = ++loadGen.current;
    formFav
      .meetings({ from: day, to: day, codes: [...CODES], zones: [...ZONES], countries: [...COUNTRIES] })
      .then((body) => {
        if (mine !== loadGen.current) return;
        setMeetings((body.meetings ?? []).filter((row) => row.date === day));
      })
      .catch(() => {
        if (mine !== loadGen.current) return;
        setMeetings((current) => current ?? []);
      });
    return () => {
      loadGen.current += 1;
    };
  }, [day]);

  const meeting = useMemo(
    () => (meetings ? pickTodayMeeting(meetings, track, title) : null),
    [meetings, track, title],
  );
  const currentKey = meetingKey(meeting);
  const raceNo =
    meeting && racePick.key === currentKey ? racePick.raceNo : meeting ? defaultRaceNumber(meeting.races) : null;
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
    const timer = window.setTimeout(() => {
      if (live) setDetailError(true);
    }, 8_000);
    formFav
      .race(where)
      .then((body) => {
        if (live) {
          window.clearTimeout(timer);
          setDetail(body);
        }
      })
      .catch(() => {
        if (live) {
          window.clearTimeout(timer);
          setDetailError(true);
        }
      });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [where?.date, where?.track, where?.race, where?.code, where?.country, where?.tz]);

  useEffect(() => {
    setOpenRace(false);
  }, [currentKey]);

  const runners = detail?.form?.runners ?? [];
  const heading = selected?.name || detail?.form?.raceName || (raceNo != null ? `Race ${raceNo}` : "Today's card");
  const post = clock(selected?.startTime ?? detail?.form?.startTime ?? null);
  const distance = usDistance(selected?.distance ?? detail?.form?.distance ?? null);
  const conditions = [selected?.raceClass || detail?.form?.raceClass, detail?.form?.condition].filter(Boolean);
  const raceButtons = useMemo(() => (meeting?.races ?? []).filter((race) => race.number != null), [meeting]);
  /**
   * A runner opens its full public horse profile (/h/ff_…, the same link the old quick-view
   * modal offered as "Open horse page"), carrying the card's pedigree and connections.
   */
  const profileHref = (name: string, facts?: HorseCardFacts): string => {
    if (!horseCode || !name.trim()) return "";
    const card = facts ?? factsFor(name);
    return horseSharePath(horseCode, name.trim(), card?.trainer ?? "", {
      breed: "",
      sire: card?.sire ?? "",
      dam: card?.dam ?? "",
      damSire: card?.damSire ?? "",
    });
  };
  const openHorse = (name: string, facts?: HorseCardFacts) => {
    const href = profileHref(name, facts);
    if (href) navigate(href);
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
      </header>

      <div className="tvg-today-races" role="tablist" aria-label="Races on today's card">
        {raceButtons.map((race) => (
          <button
            key={race.number}
            type="button"
            role="tab"
            aria-selected={race.number === raceNo}
            className={race.number === raceNo ? "is-on" : undefined}
            onClick={() => setRacePick({ key: currentKey, raceNo: race.number })}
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
              const connections = [card.jockey || runner.jockey, card.trainer || runner.trainer].filter(Boolean).join(" · ");
              const ml = morningLineLabel(card.odds);
              const form = card.form || runner.form;
              return (
                <li key={`${card.number ?? runner.number ?? index}-${name ?? "runner"}`} className={runner.scratched ? "is-out" : undefined}>
                  <SaddleTowel program={card.number ?? runner.number} />
                  <div className="tvg-today-horse">
                    {name && horseCode ? (
                      <Link className="tvg-today-name" to={profileHref(name)} aria-label={`${name}, horse profile`}>
                        {name}
                      </Link>
                    ) : (
                      <strong>{name ?? "—"}</strong>
                    )}
                    <HorsePedigreeLine horse={card} />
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
              {detailError ? "This race card is not available right now." : detail ? "No runners on this card yet." : "Loading runners…"}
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
          cardRaces={meeting.races.map((race) => race.number)}
          onRaceChange={(next) => setRacePick({ key: currentKey, raceNo: next.race })}
          onClose={() => setOpenRace(false)}
          onStats={() => setOpenRace(false)}
          onHorse={(next) => {
            setOpenRace(false);
            openHorse(next.name, next.card ?? factsFor(next.name));
          }}
        />
      ) : null}
    </section>
  );
}
