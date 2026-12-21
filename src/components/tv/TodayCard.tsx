import { useEffect, useMemo, useRef, useState } from "react";
import AiLaunch from "../../ai/AiLaunch";
import { fmtDate } from "../../appTime";
import { formFav, type IndexCode, type Meeting, type RaceDetail, type RaceWhere } from "../stayblz-data/formfavApi";
import { RaceDialog } from "../stayblz-data/formfavDialogs";
import { HorseDialog, type HorseCardFacts } from "../stayblz-data/FormFavLists";
import { RaceMoneyPills } from "../stayblz-data/RaceMoneyPills";
import { clock } from "../stayblz-data/formfavUi";
import { usDistance } from "../stayblz-data/usDistance";
import { morningLineLabel, readRunnerCard } from "../stayblz-data/runnerSheet";
import { defaultRaceNumber, trackLabelParts, tracksMatch } from "../../tv/liveBroadcasts";
import SaddleTowel from "../SaddleTowel";
import "../stayblz-data/stayblz-data.css";
import "./today-card.css";

const CODES = ["gallops", "harness", "greyhounds"] as const;
const ZONES = ["America/New_York", "America/Los_Angeles"] as const;
const COUNTRIES = ["us", "ca"] as const;

function meetingMatches(meeting: Meeting, track: string) {
  return tracksMatch(track, meeting.track) || tracksMatch(track, (meeting.slug ?? "").replace(/-/g, " "));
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

function dateLabel(date: string) {
  return fmtDate(`${date}T12:00:00Z`, { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function placeLabel(place: number) {
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return `${place}th`;
}

/** Entries for every track a Stayblz TV broadcast covers, on that broadcast's race date. */
function textNamesTrack(text: string, track: string) {
  const haystack = text.toLocaleLowerCase();
  const needle = track.toLocaleLowerCase().replace(/\s+park$/, "").trim();
  return needle.length >= 4 && haystack.includes(needle);
}

function raceNumberIn(text: string) {
  const match = /\brace\s*#?\s*(\d{1,2})\b/i.exec(text);
  return match ? Number(match[1]) : null;
}

function uniqueTracks(names: string[]) {
  const out: string[] = [];
  for (const name of names) {
    if (!name.trim()) continue;
    const index = out.findIndex((item) => tracksMatch(item, name));
    if (index < 0) out.push(name);
    else if (name.length > out[index]!.length) out[index] = name;
  }
  return out;
}

export default function TodayCard({
  tracksLabel,
  date,
  title,
  description,
  ended = false,
  namedUnderPlayer = "",
}: {
  tracksLabel: string;
  date: string;
  title?: string | null;
  description?: string | null;
  runners?: string[] | null;
  ended?: boolean;
  namedUnderPlayer?: string;
}) {
  const namedTracks = useMemo(() => trackLabelParts(tracksLabel), [tracksLabel]);
  const broadcastText = `${title ?? ""} ${description ?? ""}`;
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [openRace, setOpenRace] = useState<RaceWhere | null>(null);
  const [horse, setHorse] = useState<{ name: string; code: IndexCode; card?: HorseCardFacts } | null>(null);
  const [query, setQuery] = useState("");
  const [selectedTrack, setSelectedTrack] = useState<string | null>(null);
  const [userPicked, setUserPicked] = useState(false);
  const [horseHits, setHorseHits] = useState<{ name: string; track: string; race: number; code: IndexCode }[]>([]);
  const [horseSearch, setHorseSearch] = useState<"idle" | "loading" | "ready">("idle");
  const chipsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setMeetings([]);
    setLoadState("loading");
    formFav
      .meetings({ from: date, to: date, codes: [...CODES], zones: [...ZONES], countries: [...COUNTRIES] }, controller.signal)
      .then((body) => {
        if (controller.signal.aborted) return;
        setMeetings((body.meetings ?? []).filter((row) => row.date === date && row.races.length > 0));
        setLoadState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMeetings([]);
          setLoadState("error");
        }
      });
    return () => controller.abort();
  }, [date]);

  const labelTracks = namedTracks.length ? namedTracks : tracksLabel.trim() ? [tracksLabel.trim()] : [];
  const textTracks = meetings
    .map((meeting) => meeting.track || "")
    .filter((track) => track && textNamesTrack(broadcastText, track));
  const labelIsSingle = labelTracks.length === 1;
  const labelMatchesMeeting = labelIsSingle && meetings.some((meeting) => meetingMatches(meeting, labelTracks[0]!));
  const textNamesOtherTrack = textTracks.some((track) => !labelTracks.some((label) => tracksMatch(label, track)));
  // A multi-track channel label is not the day's slate. The Dec 20 NYRA title and description name no tracks.
  const showDayMeetings = !labelIsSingle || !labelMatchesMeeting || textNamesOtherTrack;
  const tracks = uniqueTracks(
    showDayMeetings
      ? [...meetings.map((meeting) => meeting.track || meeting.slug || "").filter(Boolean), ...labelTracks, ...textTracks]
      : labelTracks,
  );
  const onScreenRace = raceNumberIn(broadcastText);
  const onScreenTrack = textTracks.length === 1 ? textTracks[0]! : null;
  const needle = query.trim().toLocaleLowerCase();
  const visibleTracks = tracks.filter((track) => !needle || track.toLocaleLowerCase().includes(needle));
  const trackQuery = visibleTracks.length > 0 || !needle;

  useEffect(() => {
    if (!tracks.length) {
      setSelectedTrack(null);
      return;
    }
    setSelectedTrack((current) => {
      if (userPicked && current && tracks.some((track) => track === current)) return current;
      const live = onScreenTrack && tracks.find((track) => tracksMatch(track, onScreenTrack));
      if (live) return live;
      const namedRacing = labelTracks.find((label) => {
        const meeting = meetings.find((row) => meetingMatches(row, label));
        if (!meeting) return false;
        const raceNo = defaultRaceNumber(meeting.races);
        const at = Date.parse(meeting.races.find((race) => race.number === raceNo)?.startTime ?? "");
        return Number.isFinite(at) && at <= Date.now() && Date.now() - at <= 20 * 60_000;
      });
      const named = namedRacing ?? labelTracks.find((label) => meetings.some((meeting) => meetingMatches(meeting, label)));
      if (named) {
        const match = tracks.find((track) => tracksMatch(track, named));
        if (match) return match;
      }
      const racingMeeting = [...meetings].sort((a, b) => {
        const left = defaultRaceNumber(a.races);
        const right = defaultRaceNumber(b.races);
        const leftAt = Date.parse(a.races.find((race) => race.number === left)?.startTime ?? "") || Number.POSITIVE_INFINITY;
        const rightAt = Date.parse(b.races.find((race) => race.number === right)?.startTime ?? "") || Number.POSITIVE_INFINITY;
        const now = Date.now();
        const leftLive = leftAt <= now && now - leftAt <= 20 * 60_000 ? 0 : 1;
        const rightLive = rightAt <= now && now - rightAt <= 20 * 60_000 ? 0 : 1;
        return leftLive - rightLive || Math.abs(leftAt - now) - Math.abs(rightAt - now);
      })[0];
      const racing = racingMeeting ? tracks.find((track) => meetingMatches(racingMeeting, track)) : null;
      return racing ?? (current && tracks.some((track) => track === current) ? current : tracks[0]!);
    });
  }, [tracks.join("|"), onScreenTrack, meetings, userPicked]);

  useEffect(() => {
    if (!needle || trackQuery) {
      setHorseHits([]);
      setHorseSearch("idle");
      return;
    }
    let live = true;
    setHorseSearch("loading");
    const jobs = meetings.flatMap((meeting) =>
      meeting.races
        .filter((race) => race.number != null)
        .map(async (race) => {
          const where = raceWhere(meeting, race.number!);
          if (!where) return [];
          try {
            const body = await formFav.race(where);
            return (body.form?.runners ?? [])
              .map((runner) => readRunnerCard(runner).name || runner.name || "")
              .filter((name) => name.toLocaleLowerCase().includes(needle))
              .map((name) => ({
                name,
                track: meeting.track || meeting.slug || "Track",
                race: race.number!,
                code: (meeting.raceCode === "harness" ? "harness" : "gallops") as IndexCode,
              }));
          } catch {
            return [];
          }
        }),
    );
    Promise.all(jobs).then((rows) => {
      if (!live) return;
      const seen = new Set<string>();
      setHorseHits(
        rows.flat().filter((row) => {
          const key = `${row.track}|${row.race}|${row.name}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
      setHorseSearch("ready");
    });
    return () => {
      live = false;
    };
  }, [needle, trackQuery, meetings]);

  const activeTrack = selectedTrack && visibleTracks.some((track) => track === selectedTrack) ? selectedTrack : visibleTracks[0] ?? selectedTrack;
  const activeMeeting = activeTrack ? meetings.find((row) => meetingMatches(row, activeTrack)) ?? null : null;

  useEffect(() => {
    const chip = chipsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    chip?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [activeTrack, visibleTracks.length]);

  return (
    <section className="tvg-today gx-glass" aria-labelledby="tvg-today-title" id="tvg-entries">
      <header className="tvg-today-head">
        <p className="tvg-label">{ended ? "Entries and results" : "Entries"}</p>
        <h2 id="tvg-today-title">{showDayMeetings ? "Today's meetings" : tracksMatch(activeTrack || "", namedUnderPlayer) ? dateLabel(date) : activeTrack || "Today's entries"}</h2>
        {showDayMeetings || !tracksMatch(activeTrack || "", namedUnderPlayer) ? <p className="tvg-today-date">{dateLabel(date)}</p> : null}
        {showDayMeetings ? <p className="tvg-today-live">Choose a track to see its races.</p> : null}
      </header>

      {loadState === "loading" ? <p className="tvg-today-live">Loading entries for {dateLabel(date)}…</p> : null}
      {loadState === "error" ? (
        <p className="tvg-today-live">Entries for {dateLabel(date)} could not be loaded.</p>
      ) : null}

      {tracks.length > 1 ? (
        <div className="tvg-today-find">
          <label className="tvg-today-search">
            <span>Find a track or horse</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Track or horse name"
              aria-label="Find a track or horse"
            />
          </label>
          <div className="tvg-today-chips" role="listbox" aria-label="Tracks on this card" ref={chipsRef}>
            {(trackQuery ? visibleTracks : tracks).map((track) => {
              const meeting = meetings.find((row) => meetingMatches(row, track));
              const current = !!onScreenTrack && tracksMatch(onScreenTrack, track);
              return (
                <button
                  key={track}
                  type="button"
                  role="option"
                  aria-selected={track === activeTrack}
                  className={`${track === activeTrack ? "is-on" : ""}${current ? " is-current" : ""}`.trim() || undefined}
                  onClick={() => {
                    setUserPicked(true);
                    setSelectedTrack(track);
                  }}
                >
                  <strong>{meeting?.track || track}</strong>
                  <small>{dateLabel(meeting?.date || date)}</small>
                  {current ? <small>On screen</small> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {!trackQuery ? (
        <div className="tvg-today-horses">
          {horseSearch === "loading" ? <p className="tvg-today-live">Looking for “{query.trim()}”…</p> : null}
          {horseSearch === "ready" && horseHits.length === 0 ? <p className="tvg-today-live">No horse or track matches “{query.trim()}”.</p> : null}
          {horseHits.length ? (
            <ul>
              {horseHits.map((hit) => (
                <li key={`${hit.track}-${hit.race}-${hit.name}`}>
                  <button type="button" onClick={() => setHorse({ name: hit.name, code: hit.code })}>
                    {hit.name}
                  </button>
                  <small>
                    {hit.track} · Race {hit.race} · {dateLabel(date)}
                  </small>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {tracks.length === 0 ? (
        <p className="tvg-today-live">This broadcast does not name a race track.</p>
      ) : activeTrack && trackQuery ? (
        <TrackEntries
          key={activeTrack}
          track={activeTrack}
          date={date}
          meeting={activeMeeting}
          ready={loadState === "ready"}
          onScreen={!!onScreenTrack && tracksMatch(onScreenTrack, activeTrack)}
          onScreenRace={onScreenTrack && tracksMatch(onScreenTrack, activeTrack) ? onScreenRace : null}
          showTrackName={tracks.length > 1}
          onRace={setOpenRace}
          onHorse={setHorse}
        />
      ) : null}

      {openRace ? (
        <RaceDialog
          where={openRace}
          onClose={() => setOpenRace(null)}
          onStats={() => setOpenRace(null)}
          onHorse={(next) => {
            setOpenRace(null);
            setHorse({ name: next.name, code: openRace.code === "harness" ? "harness" : "gallops", card: next.card });
          }}
        />
      ) : null}
      {horse ? (
        <HorseDialog
          name={horse.name}
          code={horse.code}
          card={horse.card}
          onClose={() => setHorse(null)}
          onRace={(where) => {
            setHorse(null);
            setOpenRace(where);
          }}
        />
      ) : null}
    </section>
  );
}

function TrackEntries({
  track,
  date,
  meeting,
  ready,
  onScreen,
  onScreenRace,
  showTrackName,
  onRace,
  onHorse,
}: {
  track: string;
  date: string;
  meeting: Meeting | null;
  ready: boolean;
  onScreen: boolean;
  onScreenRace: number | null;
  showTrackName: boolean;
  onRace: (where: RaceWhere) => void;
  onHorse: (horse: { name: string; code: IndexCode; card?: HorseCardFacts }) => void;
}) {
  const races = (meeting?.races ?? []).filter((race) => race.number != null);
  const [raceNo, setRaceNo] = useState<number | null>(null);
  const [detail, setDetail] = useState<RaceDetail | null>(null);
  const [detailError, setDetailError] = useState(false);
  const selected = races.find((race) => race.number === raceNo) ?? null;
  const where = meeting && raceNo != null ? raceWhere(meeting, raceNo) : null;
  const horseCode: IndexCode | null = meeting?.raceCode === "gallops" || meeting?.raceCode === "harness" ? meeting.raceCode : null;

  useEffect(() => {
    if (!meeting) {
      setRaceNo(null);
      return;
    }
    const named = onScreenRace != null && meeting.races.some((race) => race.number === onScreenRace) ? onScreenRace : null;
    setRaceNo(named ?? defaultRaceNumber(meeting.races));
  }, [meeting, onScreenRace]);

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

  const runners = detail?.form?.runners ?? [];
  const current = onScreen;
  const hasResults = (detail?.results?.placings ?? []).some((row) => row.position != null);

  return (
    <section className={`tvg-today-track${current ? " is-current" : ""}`} aria-label={`${meeting?.track || track} entries`}>
      {showTrackName || current ? (
        <header className="tvg-today-head">
          {showTrackName ? <h3>{meeting?.track || track}</h3> : null}
          {current ? <p className="tvg-today-live">On screen now{onScreenRace != null && raceNo === onScreenRace ? ` · Race ${raceNo}` : ""}</p> : null}
        </header>
      ) : null}

      {ready && !meeting ? (
        <p className="tvg-today-live">No racing at {track} on {dateLabel(date)}.</p>
      ) : null}

      {meeting ? (
        <>
          <div className="tvg-today-races" role="tablist" aria-label={`${meeting.track || track} races`}>
            {races.map((race) => (
              <button
                key={race.number}
                type="button"
                role="tab"
                className={race.number === raceNo ? "is-on" : undefined}
                aria-selected={race.number === raceNo}
                aria-label={`Race ${race.number}`}
                onClick={() => setRaceNo(race.number)}
              >
                {race.number}
              </button>
            ))}
          </div>

          {selected && raceNo != null ? (
            <div className="tvg-today-race">
              <strong>{selected.name || detail?.form?.raceName || `Race ${raceNo}`}</strong>
              <p className="tvg-today-meta sd-num">
                {[clock(detail?.form?.startTime ?? selected.startTime ?? null), usDistance(detail?.form?.distance ?? selected.distance ?? null), detail?.form?.raceClass || selected.raceClass, detail?.form?.condition]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <RaceMoneyPills race={detail?.form ?? selected} />
            </div>
          ) : null}

          {hasResults ? <p className="tvg-today-live">Results</p> : <p className="tvg-today-live">Entries</p>}

          <ol className="tvg-today-runners">
            {runners.length
              ? runners.map((runner, index) => {
                  const card = readRunnerCard(runner);
                  const name = card.name || runner.name;
                  const line = pedigree(card.sire || runner.sire, card.dam || runner.dam);
                  const connections = [card.jockey || runner.jockey, card.trainer || runner.trainer].filter(Boolean).join(" · ");
                  const ml = morningLineLabel(card.odds);
                  const form = card.form || runner.form;
                  const ageSex = card.age && card.sex ? `${card.age}${card.sex.slice(0, 1)}` : [card.age, card.sex].filter(Boolean).join(" ");
                  const facts = [ageSex, card.post ? `PP ${card.post}` : ""].filter(Boolean).join(" · ");
                  const place = detail?.results?.placings?.find(
                    (row) => (card.number != null && row.number === card.number) || (name && row.name === name),
                  )?.position;
                  return (
                    <li key={`${card.number ?? runner.number ?? index}-${name ?? "runner"}`} className={runner.scratched ? "is-out" : undefined}>
                      <SaddleTowel program={card.number ?? runner.number} />
                      <div className="tvg-today-horse">
                        {place ? <small className="tvg-today-place">Finished {placeLabel(place)}</small> : null}
                        {name && horseCode ? (
                          <button
                            type="button"
                            className="tvg-today-name"
                            onClick={() =>
                              onHorse({
                                name: name.trim(),
                                code: horseCode,
                                card: {
                                  sire: card.sire || runner.sire,
                                  dam: card.dam || runner.dam,
                                  damSire: card.damSire,
                                  jockey: card.jockey || runner.jockey,
                                  trainer: card.trainer || runner.trainer,
                                  owner: card.owner,
                                  breeder: card.breeder,
                                  age: card.age,
                                  sex: card.sex,
                                  form: card.form || runner.form,
                                  morningLine: card.odds,
                                  post: detail?.form?.startTime ?? selected?.startTime ?? null,
                                  distance: detail?.form?.distance ?? selected?.distance ?? null,
                                  track: meeting.track ?? null,
                                  raceDate: detail?.form?.date || meeting.date || null,
                                  raceNumber: raceNo,
                                  slug: meeting.slug ?? null,
                                  country: meeting.country ?? null,
                                  timezone: meeting.timezone ?? null,
                                  code: horseCode,
                                },
                              })
                            }
                          >
                            {name}
                          </button>
                        ) : (
                          <strong>{name ?? "—"}</strong>
                        )}
                        {line ? <small>{line}</small> : null}
                        {connections ? <small>{connections}</small> : null}
                        {facts ? <small className="sd-num tvg-today-facts">{facts}</small> : null}
                        <small className="sd-num">{[ml !== "—" ? `ML ${ml}` : "", form ? `Form ${form}` : ""].filter(Boolean).join(" · ")}</small>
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
              <button type="button" className="tvg-btn" onClick={() => onRace(where)}>
                Race detail
              </button>
            ) : null}
            {meeting.track && raceNo != null && raceNo >= 1 ? (
              <AiLaunch
                tool="race-briefing"
                label="AI Race Briefing"
                prefill={{
                  race: selected?.name ?? "",
                  raceNumber: String(raceNo),
                  track: meeting.track,
                  date: meeting.date,
                  distance: selected?.distance ?? "",
                  raceClass: selected?.raceClass ?? "",
                  source: "stayblz-tv",
                }}
              />
            ) : null}
          </div>
        </>
      ) : null}

    </section>
  );
}
