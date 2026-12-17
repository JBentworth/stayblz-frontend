import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { conditionsLine, dueChip, purseLine } from "./format";
import type { RaceDetail, RaceSummary } from "./api";
import type { HeroOverlay } from "./TrackVisual";
import { OfficialFormLink } from "./ui";

type Dream = {
  id: string;
  name: string;
  grade: string;
  nextKind: string;
  nextDueOn: string | null;
  purseAddedCents: number | null;
  purseEstimatedCents: number | null;
  sexes: string[];
  ageMin: number | null;
  ageMax: number | null;
  summary: string;
  eligibilityNote: string;
  distance: string;
  formUrl: string;
  seedOnly: boolean;
  payable: boolean;
  closedLabel: string;
};

export function dreamFromSummary(race: RaceSummary): Dream {
  return {
    id: race.id,
    name: race.name,
    grade: race.grade,
    nextKind: race.nextKind,
    nextDueOn: race.nextDueOn,
    purseAddedCents: race.purseAddedCents,
    purseEstimatedCents: race.purseEstimatedCents,
    sexes: race.sexes,
    ageMin: race.ageMin,
    ageMax: race.ageMax,
    summary: race.summary,
    eligibilityNote: "",
    distance: race.distance,
    formUrl: race.formUrl,
    seedOnly: race.seedOnly,
    payable: race.payable,
    closedLabel: race.closedLabel,
  };
}

export function dreamFromDetail(race: RaceDetail, nextKind = "", nextDueOn: string | null = null): Dream {
  const next = race.deadlines.find((item) => item.dueOn) ?? race.deadlines[0];
  return {
    id: race.id,
    name: race.name,
    grade: race.grade,
    nextKind: nextKind || next?.paymentKind || next?.label || "",
    nextDueOn: nextDueOn || next?.dueOn || null,
    purseAddedCents: race.purseAddedCents,
    purseEstimatedCents: race.purseEstimatedCents,
    sexes: race.sexes,
    ageMin: race.ageMin,
    ageMax: race.ageMax,
    summary: race.summary,
    eligibilityNote: race.eligibilityNote,
    distance: race.distance,
    formUrl: race.formUrl,
    seedOnly: race.seedOnly,
    payable: race.payable,
    closedLabel: race.closedLabel,
  };
}

export function heroOverlay(race: Dream): HeroOverlay {
  const purse = purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueChip(race.nextKind, race.nextDueOn);
  return {
    title: race.name,
    purse: purse?.amount,
    purseLabel: purse?.label,
    grade: race.grade,
    due: due || undefined,
  };
}

/** Purse, the race, the next payment, and the way in. */
export default function StakeDream({ race, compact, bare, onHero }: { race: Dream; compact?: boolean; bare?: boolean; onHero?: boolean }) {
  const flags = useFeatures();
  const purse = purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueChip(race.nextKind, race.nextDueOn);
  const conditions = conditionsLine(race.sexes, race.ageMin, race.ageMax, compact ? "" : "", race.distance, race.summary);
  const pay = flags.nominationPay;
  return (
    <div className="nom-dream">
      {!onHero && purse ? (
        <p className="nom-purse">
          <span>{purse.label}</span>
          {purse.amount}
        </p>
      ) : null}
      {compact ? null : <h1>{race.name}</h1>}
      {!onHero && race.grade ? <p className="nom-kicker">{race.grade}</p> : null}
      {conditions ? <p className="nom-meta">{conditions}</p> : null}
      {!onHero && due ? <p className="nom-due">{due}</p> : null}
      {race.closedLabel ? <p className="nom-closed">{race.closedLabel}</p> : null}
      {bare || race.closedLabel || race.payable === false ? null : race.seedOnly ? (
        <OfficialFormLink url={race.formUrl} />
      ) : pay ? (
        <Link className="nom-btn nom-btn-glass" to={`/nominations/races/${race.id}/pay`}>
          Nominate & pay
        </Link>
      ) : race.formUrl ? (
        <a className="nom-btn nom-btn-glass" href={race.formUrl} target="_blank" rel="noreferrer">
          Official form
        </a>
      ) : null}
    </div>
  );
}
