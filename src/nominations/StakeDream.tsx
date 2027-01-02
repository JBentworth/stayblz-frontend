import { useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { conditionsLine, dayLabel, distanceLabel, dueChip, moneyCents, nextUpcomingPayment, paymentTitle, purseLine, shopPurseLabel } from "./format";
import type { RaceDetail, RaceSummary } from "./api";
import type { HeroOverlay } from "./TrackVisual";
import { OfficialFormLink } from "./ui";
import StakeResults from "./StakeResults";
import { dedupePayments, raceDateOrTba } from "./raceDates";
import { latePayBadge, latePayOffer, ranLabel, raceHasRun, type StakeResult } from "./stakeWindow";

const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan",
  MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

const SCHEDULE_PREVIEW = 3;

type DreamDeadline = {
  label: string;
  dueOn: string | null;
  amountCents: number | null;
  dueNote: string;
  kind: string;
};

type Dream = {
  id: string;
  name: string;
  year: number | null;
  grade: string;
  trackName: string;
  state: string;
  nextKind: string;
  nextDueOn: string | null;
  purseAddedCents: number | null;
  purseEstimatedCents: number | null;
  sexes: string[];
  ageMin: number | null;
  ageMax: number | null;
  summary: string;
  eligibilityNote: string;
  trialsText: string;
  finalsText: string;
  raceDateStart: string | null;
  raceDateEnd: string | null;
  ranOn: string | null;
  raceOn: string | null;
  distance: string;
  formUrl: string;
  officialPageUrl: string;
  seedOnly: boolean;
  payable: boolean;
  closedLabel: string;
  window: string;
  statusBucket: string;
  latePayAvailable: boolean | null;
  latePayOpen: boolean | null;
  supplementalOpen: boolean | null;
  latePayDueOn: string | null;
  latePayDeadline: string | null;
  latePayAmountCents: number | null;
  latePayKind: string;
  result: StakeResult | null;
  deadlines: DreamDeadline[];
};

function fromDeadline(item: { label: string; dueOn: string | null; amountCents?: number | null; dueNote?: string; kind?: string; paymentKind?: string }): DreamDeadline {
  return {
    label: item.label,
    dueOn: item.dueOn,
    amountCents: item.amountCents ?? null,
    dueNote: item.dueNote ?? "",
    kind: item.paymentKind || item.kind || "",
  };
}

function listDeadlines(race: RaceSummary): DreamDeadline[] {
  if (race.deadlines.length) return dedupePayments(race.deadlines.map(fromDeadline));
  if (race.nextDueOn || race.nextLabel) {
    return [{
      label: race.nextLabel || "Payment",
      dueOn: race.nextDueOn,
      amountCents: race.nextAmountCents,
      dueNote: "",
      kind: race.nextKind,
    }];
  }
  return [];
}

export function dreamFromSummary(race: RaceSummary): Dream {
  return {
    id: race.id,
    name: race.name,
    year: race.year,
    grade: race.grade,
    trackName: race.trackName,
    state: race.state,
    nextKind: race.nextKind,
    nextDueOn: race.nextDueOn,
    purseAddedCents: race.purseAddedCents,
    purseEstimatedCents: race.purseEstimatedCents,
    sexes: race.sexes,
    ageMin: race.ageMin,
    ageMax: race.ageMax,
    summary: race.summary,
    eligibilityNote: race.eligibilityNote,
    trialsText: race.trialsText,
    finalsText: race.finalsText,
    raceDateStart: race.raceDateStart,
    raceDateEnd: race.raceDateEnd,
    ranOn: race.ranOn,
    raceOn: race.raceOn,
    distance: race.distance,
    formUrl: race.formUrl,
    officialPageUrl: race.officialPageUrl,
    seedOnly: race.seedOnly,
    payable: race.payable,
    closedLabel: race.closedLabel,
    window: race.window,
    statusBucket: race.statusBucket,
    latePayAvailable: race.latePayAvailable,
    latePayOpen: race.latePayOpen,
    supplementalOpen: race.supplementalOpen,
    latePayDueOn: race.latePayDueOn,
    latePayDeadline: race.latePayDeadline,
    latePayAmountCents: race.latePayAmountCents,
    latePayKind: race.latePayKind,
    result: race.result,
    deadlines: listDeadlines(race),
  };
}

export function dreamFromDetail(race: RaceDetail, nextKind = "", nextDueOn: string | null = null): Dream {
  const next = nextUpcomingPayment(race.deadlines);
  return {
    id: race.id,
    name: race.name,
    year: race.year,
    grade: race.grade,
    trackName: race.trackName,
    state: race.state,
    nextKind: nextKind || next?.paymentKind || "",
    nextDueOn: nextDueOn || next?.dueOn || null,
    purseAddedCents: race.purseAddedCents,
    purseEstimatedCents: race.purseEstimatedCents,
    sexes: race.sexes,
    ageMin: race.ageMin,
    ageMax: race.ageMax,
    summary: race.summary,
    eligibilityNote: race.eligibilityNote,
    trialsText: race.trialsText,
    finalsText: race.finalsText,
    raceDateStart: race.raceDateStart,
    raceDateEnd: race.raceDateEnd,
    ranOn: race.ranOn,
    raceOn: race.raceOn,
    distance: race.distance,
    formUrl: race.formUrl,
    officialPageUrl: race.officialPageUrl,
    seedOnly: race.seedOnly,
    payable: race.payable,
    closedLabel: race.closedLabel,
    window: race.window,
    statusBucket: race.statusBucket,
    latePayAvailable: race.latePayAvailable,
    latePayOpen: race.latePayOpen,
    supplementalOpen: race.supplementalOpen,
    latePayDueOn: race.latePayDueOn,
    latePayDeadline: race.latePayDeadline,
    latePayAmountCents: race.latePayAmountCents,
    latePayKind: race.latePayKind,
    result: race.result,
    deadlines: dedupePayments(race.deadlines.map((item) => fromDeadline(item))),
  };
}

export function heroOverlay(race: Dream, splitOn = false): HeroOverlay {
  const purse = purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = splitOn && raceHasRun(race) ? ranLabel(race) : dueChip(race.nextKind, race.nextDueOn);
  return {
    title: race.name,
    purse: purse?.amount,
    purseLabel: purse?.label,
    grade: race.grade,
    due: due || undefined,
  };
}

function trackLine(race: Dream): string {
  const state = STATE_NAMES[race.state] || race.state;
  return [race.trackName, state].filter(Boolean).join(" · ");
}

function eligibilityLine(race: Dream): string {
  if (race.eligibilityNote) return race.eligibilityNote;
  if (race.summary) return race.summary;
  return conditionsLine(race.sexes, race.ageMin, race.ageMax, "", "", "");
}

function datesLine(race: Dream): { trials: string; finals: string; end: string; tba: boolean } {
  const trials = raceDateOrTba(race.trialsText);
  const finals = raceDateOrTba(race.finalsText);
  const end = race.raceDateEnd ? dayLabel(race.raceDateEnd, race.raceDateEnd) : "";
  return { trials, finals, end, tba: !trials && !finals && !end };
}

function dueText(item: DreamDeadline): string {
  if (item.dueOn) return dayLabel(item.dueOn);
  if (item.dueNote) return item.dueNote;
  return "Due date not stated";
}

/** Purse, the race, the next payment, and the way in. */
export default function StakeDream({
  race,
  compact,
  bare,
  onHero,
  shop,
}: {
  race: Dream;
  compact?: boolean;
  bare?: boolean;
  onHero?: boolean;
  shop?: boolean;
}) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const purse = purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueChip(race.nextKind, race.nextDueOn);
  const conditions = conditionsLine(race.sexes, race.ageMin, race.ageMax, compact ? "" : "", race.distance, race.summary);
  const pay = flags.nominationPay;
  const place = trackLine(race);
  const dates = datesLine(race);
  const eligibility = eligibilityLine(race);
  const distance = distanceLabel(race.distance);
  const payments = dedupePayments(race.deadlines);
  const shown = open ? payments : payments.slice(0, SCHEDULE_PREVIEW);
  const extra = payments.length - shown.length;
  const formUrl = race.formUrl || race.officialPageUrl;
  const Title = compact ? "h2" : "h1";
  const splitOn = flags.stakesUpcomingPast;
  const late = splitOn ? latePayBadge(race) : "";
  const lateOpen = splitOn && Boolean(latePayOffer(race));
  const ran = splitOn && raceHasRun(race);
  const closed = lateOpen ? "" : race.closedLabel || (ran ? ranLabel(race) : "");

  return (
    <div className="nom-dream">
      {shop || compact ? (
        <div className="nom-stake-id">
          <Title className="nom-stake-name">{race.name}</Title>
          {race.year != null && !race.name.includes(String(race.year)) ? <span className="nom-year-pill">{race.year}</span> : null}
        </div>
      ) : (
        <>
          {!onHero && purse ? (
            <p className="nom-purse">
              <span>{purse.label}</span>
              {purse.amount}
            </p>
          ) : null}
          {onHero ? (
            <Title className="nom-sr">{race.name}</Title>
          ) : (
          <div className="nom-stake-id">
            <Title className="nom-stake-name">{race.name}</Title>
            {race.year != null && !race.name.includes(String(race.year)) ? <span className="nom-year-pill">{race.year}</span> : null}
          </div>
          )}
        </>
      )}
      {(place && !onHero) || race.grade ? (
        <p className="nom-kicker">
          {[onHero ? "" : place, race.grade].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {shop || compact ? (
        <dl className="nom-race-facts">
          <div>
            <dt>Purse</dt>
            <dd className={shopPurseLabel(race.purseAddedCents, race.purseEstimatedCents) === "Purse TBA" ? "is-tba" : undefined}>
              {shopPurseLabel(race.purseAddedCents, race.purseEstimatedCents)}
            </dd>
          </div>
          {distance ? (
            <div>
              <dt>Distance</dt>
              <dd>{distance}</dd>
            </div>
          ) : null}
          <div>
            <dt>Trials</dt>
            <dd className={dates.trials ? undefined : "is-tba"}>{dates.trials || (dates.tba ? "Dates TBA" : "—")}</dd>
          </div>
          <div>
            <dt>Finals</dt>
            <dd className={dates.finals ? undefined : "is-tba"}>{dates.finals || (dates.tba ? "Dates TBA" : "—")}</dd>
          </div>
          {dates.end ? (
            <div>
              <dt>Through</dt>
              <dd>{dates.end}</dd>
            </div>
          ) : null}
          {eligibility ? (
            <div className="nom-race-facts-wide">
              <dt>Eligibility</dt>
              <dd>{eligibility}</dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <>
          {conditions ? <p className="nom-meta">{conditions}</p> : null}
          <dl className="nom-race-facts">
            <div>
              <dt>Trials</dt>
              <dd className={dates.trials ? undefined : "is-tba"}>{dates.trials || (dates.tba ? "Dates TBA" : "—")}</dd>
            </div>
            <div>
              <dt>Finals</dt>
              <dd className={dates.finals ? undefined : "is-tba"}>{dates.finals || (dates.tba ? "Dates TBA" : "—")}</dd>
            </div>
            {dates.end ? (
              <div>
                <dt>Through</dt>
                <dd>{dates.end}</dd>
              </div>
            ) : null}
            {race.eligibilityNote ? (
              <div className="nom-race-facts-wide">
                <dt>Eligibility</dt>
                <dd>{race.eligibilityNote}</dd>
              </div>
            ) : null}
          </dl>
        </>
      )}
      {(shop || compact) && payments.length ? (
        <div className="nom-pay-schedule">
          <p className="nom-kicker">Payment schedule</p>
          <ol>
            {shown.map((item, index) => (
              <li key={`${item.label}-${item.dueOn ?? item.dueNote}-${index}`}>
                <span>{paymentTitle(item.label, item.kind)}</span>
                <span>{dueText(item)}</span>
                {item.amountCents != null ? <span>{moneyCents(item.amountCents)}</span> : null}
              </li>
            ))}
          </ol>
          {payments.length > SCHEDULE_PREVIEW ? (
            <button type="button" className="nom-btn nom-btn-quiet nom-more" onClick={() => setOpen((value) => !value)}>
              {open ? "Show fewer payments" : `+${extra} more`}
            </button>
          ) : null}
        </div>
      ) : null}
      {!onHero && due && !(shop || compact) ? <p className="nom-due">{due}</p> : null}
      {late ? <p className="nom-late-pay">{late}</p> : null}
      {closed ? <p className="nom-closed">{closed}</p> : null}
      {ran ? <StakeResults result={race.result} /> : null}
      {bare ? null : (closed || race.payable === false) && !lateOpen ? (
        shop ? (
          <div className="nom-stake-actions">
            <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${race.id}`}>
              View details
            </Link>
          </div>
        ) : null
      ) : (
        <div className="nom-stake-actions">
          {race.seedOnly ? (
            <OfficialFormLink url={formUrl} />
          ) : pay ? (
            <Link className="nom-btn nom-btn-glass" to={`/nominations/races/${race.id}/pay`}>
              Nominate & pay
            </Link>
          ) : formUrl ? (
            <a className="nom-btn nom-btn-glass" href={formUrl} target="_blank" rel="noreferrer">
              Official form
            </a>
          ) : null}
          {shop ? (
            <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${race.id}`}>
              View details
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
