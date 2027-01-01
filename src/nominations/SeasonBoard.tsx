import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { community } from "../components/community/api";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type HubSeason, type HubSeasonStake } from "./api";
import { dayLabel, moneyCents } from "./format";
import { raceDateOrTba } from "./raceDates";
import { displayHorseName } from "./horseName";
import StakeResults from "./StakeResults";
import StakeWindowToggle from "./StakeWindowToggle";
import { inStakeWindow, latePayBadge, ranLabel, raceHasRun, readStakeWindow, type StakeWindow } from "./stakeWindow";

function estimateLine(stake: HubSeasonStake) {
  if (!stake.estimate) return "";
  const amount = moneyCents(stake.estimate.cents);
  return amount ? `Est. purse ${amount} · ${stake.estimate.basisYear}` : "";
}

function Reminder({ userId, raceId }: { userId: string; raceId: string }) {
  const [horses, setHorses] = useState<{ id: string; name: string }[] | null>(null);
  const [horseId, setHorseId] = useState("");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function open() {
    if (horses) return;
    try {
      const body = await community.personHorses(userId);
      const rows = (body.horses ?? []).map((horse) => ({ id: horse.id, name: displayHorseName(horse.name, { sire: horse.sire, dam: horse.dam, foalYear: horse.foaledYear, color: horse.color, sex: horse.sex }) })).filter((horse) => horse.id);
      setHorses(rows);
      setHorseId(rows[0]?.id ?? "");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Horses couldn't be loaded.");
      setHorses([]);
    }
  }

  async function save(daysFromNow: 14 | 7 | 1) {
    if (!horseId || busy) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.seasonReminder(horseId, raceId, daysFromNow);
      setSaved("Reminder saved");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That reminder couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (saved) return <p className="nom-state is-paid">{saved}</p>;
  return (
    <div className="nom-season-remind">
      <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void open()}>
        Add reminder
      </button>
      {horses && horses.length > 1 ? (
        <div className="nom-chips" role="group" aria-label="Horse">
          {horses.map((horse) => (
            <button key={horse.id} type="button" className="nom-chip" aria-pressed={horseId === horse.id} onClick={() => setHorseId(horse.id)}>
              {horse.name}
            </button>
          ))}
        </div>
      ) : null}
      {horses && !horses.length ? <p className="nom-meta">Add a horse before setting a reminder.</p> : null}
      {horseId ? (
        <div className="nom-chips" role="group" aria-label="Remind me">
          {([14, 7, 1] as const).map((days) => (
            <button key={days} type="button" className="nom-chip" disabled={busy} onClick={() => void save(days)}>
              {days === 1 ? "1 day" : `${days} days`}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
    </div>
  );
}

function stakeLike(stake: HubSeasonStake) {
  return {
    placeholder: stake.placeholder,
    closedLabel: stake.closedLabel,
    payable: stake.payable,
    raceOn: stake.raceOn,
    ranOn: stake.ranOn,
    window: stake.window,
    statusBucket: stake.statusBucket,
    latePayAvailable: stake.latePayAvailable,
    latePayOpen: stake.latePayOpen,
    supplementalOpen: stake.supplementalOpen,
    latePayDueOn: stake.latePayDueOn,
    latePayDeadline: stake.latePayDeadline,
    latePayAmountCents: stake.latePayAmountCents,
    latePayKind: stake.latePayKind,
    deadlines: stake.deadlines.map((deadline) => ({
      dueOn: deadline.dueOn,
      label: deadline.label,
      amountCents: deadline.amountCents,
    })),
    result: stake.result,
  };
}

function Stake({ stake, userId, splitOn }: { stake: HubSeasonStake; userId: string; splitOn: boolean }) {
  const estimate = estimateLine(stake);
  const like = stakeLike(stake);
  const late = splitOn ? latePayBadge(like) : "";
  const ran = splitOn && (like.statusBucket === "past" || raceHasRun(like));
  const closed = late ? "" : stake.closedLabel || (ran ? ranLabel(like) : "");
  return (
    <li className="nom-card gx-glass nom-season-stake">
      <h3>{stake.placeholder || !stake.sourceRaceId ? stake.name : <Link to={`/nominations/races/${stake.sourceRaceId}`}>{stake.name}</Link>}</h3>
      {closed ? <p className="nom-closed">{closed}</p> : null}
      {late ? <p className="nom-late-pay">{late}</p> : null}
      {stake.notice ? <p className="nom-meta">{stake.notice}</p> : null}
      {estimate ? <p className="nom-meta">{estimate}</p> : null}
      {stake.trialsText ? <p className="nom-meta">{raceDateOrTba(stake.trialsText)}</p> : null}
      {stake.finalsText ? <p className="nom-meta">{raceDateOrTba(stake.finalsText)}</p> : null}
      {stake.deadlines.length ? (
        <ul className="nom-quiet-list">
          {stake.deadlines.map((deadline) => (
            <li key={`${deadline.id}-${deadline.label}`}>
              <span>{[deadline.label, deadline.dueOn ? dayLabel(deadline.dueOn) : "", deadline.amountCents != null ? moneyCents(deadline.amountCents) : ""].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {stake.horses.length ? (
        <ul className="nom-quiet-list">
          {stake.horses.map((horse) => (
            <li key={`${horse.horse}-${horse.status}`}>
              <span>{[horse.horse, horse.status, horse.payment && horse.payment !== "unpaid" ? horse.payment : ""].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {splitOn && ran ? <StakeResults result={stake.result} /> : null}
      {stake.placeholder && userId && stake.sourceRaceId ? <Reminder userId={userId} raceId={stake.sourceRaceId} /> : null}
      {!stake.placeholder && stake.sourceRaceId ? (
        <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${stake.sourceRaceId}`}>View details</Link>
      ) : null}
    </li>
  );
}

export default function SeasonBoard({ seasons, defaultYear, userId }: { seasons: HubSeason[]; defaultYear: number | null; userId: string }) {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const first = seasons.find((season) => season.year === defaultYear) ?? seasons[0];
  const [year, setYear] = useState(first?.year ?? 0);
  const current = seasons.find((season) => season.year === year) ?? first;
  const stakes = useMemo(() => {
    if (!current) return [];
    if (!splitOn) return current.stakes;
    return current.stakes.filter((stake) => inStakeWindow(stakeLike(stake), windowView));
  }, [current, splitOn, windowView]);
  if (!current) return null;
  return (
    <section data-reveal="">
      <h2>Stakes by season</h2>
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) => {
            const query = new URLSearchParams(params);
            if (next === "past") query.set("when", "past");
            else query.delete("when");
            setParams(query, { replace: true });
          }}
        />
      ) : null}
      <div className="nom-seasons" role="group" aria-label="Season">
        {seasons.map((season) => (
          <button
            key={season.year}
            type="button"
            aria-pressed={season.year === current.year}
            aria-label={season.closed ? `${season.year}, season closed` : String(season.year)}
            onClick={() => setYear(season.year)}
          >
            {season.year}
          </button>
        ))}
      </div>
      {current.closed ? <p className="nom-closed">Season closed</p> : null}
      <ol className="nom-list">
        {stakes.map((stake) => (
          <Stake key={stake.id} stake={stake} userId={userId} splitOn={splitOn} />
        ))}
      </ol>
    </section>
  );
}
