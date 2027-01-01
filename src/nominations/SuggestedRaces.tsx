import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { horseFieldHref } from "../components/community/horseField";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type Suggestion, type Suggestions } from "./api";
import { suggestionReason } from "./format";
import { racingAge } from "./racingAge";
import { inStakeWindow } from "./stakeWindow";
import { LoadState, OfficialFormLink } from "./ui";
import "./nominations.css";

function RaceOffer({
  horseId,
  item,
  pointed,
  currentAge,
  onPoint,
}: {
  horseId: string;
  item: Suggestion;
  pointed: boolean;
  currentAge?: number | null;
  onPoint: (raceId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function point() {
    if (busy || pointed) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.setNomination(horseId, item.raceId, "nominated");
      onPoint(item.raceId);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That race couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="nom-card gx-glass">
      <p className="nom-horse">{item.raceName}</p>
      <p className="nom-meta">{[item.trackName, item.year ? String(item.year) : ""].filter(Boolean).join(" · ")}</p>
      {item.summary ? <p className="nom-meta">{item.summary}</p> : null}
      {item.reasons
        .filter((reason) => !item.summary || !/^breed is /i.test(reason))
        .map((reason) => (
          <p key={reason} className="nom-reason">
            {suggestionReason(reason, item.fixes, currentAge)}
          </p>
        ))}
      {item.fixes.map((fix) => (
        <Link key={`${fix.field}-${fix.label}`} className="nom-btn nom-btn-quiet" to={horseFieldHref(fix.horseId, fix.field)}>
          {fix.label}
        </Link>
      ))}
      {item.closedLabel ? <p className="nom-closed">{item.closedLabel}</p> : null}
      {item.payable === false || item.closedLabel ? (
        <Link className="nom-btn nom-btn-quiet" to={`/nominations/races/${item.raceId}`}>View details</Link>
      ) : item.seedOnly ? (
        item.formUrl ? <OfficialFormLink url={item.formUrl} /> : <Link className="nom-btn nom-btn-glass" to={`/nominations/races/${item.raceId}`}>Open the race</Link>
      ) : pointed ? (
        <p className="nom-state is-paid">Pointed at this race</p>
      ) : (
        <button type="button" className="nom-btn nom-btn-glass" onClick={() => void point()} disabled={busy}>
          {busy ? "Saving…" : "Point to this race"}
        </button>
      )}
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

const PREVIEW = 5;

/** Top 5, plus any later row that still has a one-tap fix. */
function visibleSuggestions(items: Suggestion[], open: boolean, keepFixes: boolean): Suggestion[] {
  if (open || items.length <= PREVIEW) return items;
  const head = items.slice(0, PREVIEW);
  if (!keepFixes) return head;
  const shown = new Set(head.map((item) => item.raceId));
  return [...head, ...items.filter((item) => item.fixes.length > 0 && !shown.has(item.raceId))];
}

function SuggestionGroup({
  title,
  note,
  items,
  keepFixes,
  horseId,
  currentAge,
  pointed,
  onPoint,
}: {
  title: string;
  note?: string;
  items: Suggestion[];
  keepFixes: boolean;
  horseId: string;
  currentAge?: number | null;
  pointed: string[];
  onPoint: (raceId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const shown = visibleSuggestions(items, open, keepFixes);
  const hidden = items.length - shown.length;
  return (
    <>
      <h3 className="nom-sub">{title}</h3>
      {note ? <p className="nom-lead">{note}</p> : null}
      <ul className="nom-list">
        {shown.map((item) => (
          <RaceOffer key={item.raceId} horseId={horseId} item={item} currentAge={currentAge} pointed={pointed.includes(item.raceId)} onPoint={onPoint} />
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" className="nom-btn nom-btn-quiet nom-more" onClick={() => setOpen(true)}>
          Show all ({items.length})
        </button>
      )}
    </>
  );
}

/** Eligible races, plus an Eligibility unclear group that stays visible. */
export default function SuggestedRaces({
  horseId,
  horseName,
  foaledYear,
}: {
  horseId: string;
  horseName: string;
  foaledYear?: number | null;
}) {
  const currentAge = racingAge(foaledYear);
  const splitOn = useFeatures().stakesUpcomingPast;
  const [data, setData] = useState<Suggestions | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pointed, setPointed] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    nominationsApi
      .suggestions(horseId)
      .then((next) => {
        if (live) setData(next);
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 404) {
          setHidden(false);
          setData({ eligible: [], unclear: [], gaps: [], eligibleCount: 0, breed: "" });
          setError("");
        } else setError(reason instanceof ApiError ? reason.message : "Suggestions couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  if (hidden) return null;
  const missing = (data?.gaps ?? []).filter((gap) => gap.field === "breed" || gap.field === "sex" || gap.field === "foaledYear" || gap.field === "foalYear");
  const eligible = (data?.eligible ?? []).filter((item) => !splitOn || inStakeWindow(item, "upcoming"));
  const unclear = (data?.unclear ?? []).filter((item) => !splitOn || inStakeWindow(item, "upcoming"));
  const empty = data && !missing.length && eligible.length === 0 && unclear.length === 0;

  return (
    <section className="nom nom-section cm-card gx-glass" id="suggested-races" aria-labelledby="nom-suggest-title">
      <h2 id="nom-suggest-title">Suggested races</h2>
      <p className="nom-lead">From {horseName}'s profile. Nothing here asks you to type the horse again.</p>
      <LoadState loading={!data && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {missing.length > 0 && (
        <div className="nom-gap">
          <p className="nom-lead">
            Add {missing.map((gap) => gap.label.replace(/^Add /i, "").replace(/ to check eligibility$/i, "")).join(", ")} before this list can show races {horseName} can run.
          </p>
          <Link className="nom-btn nom-btn-glass" to={horseFieldHref(missing[0].horseId || horseId, missing[0].field)}>
            {missing[0].label || "Add it"}
          </Link>
        </div>
      )}
      {empty && (
        <p className="nom-lead">No race suggestions yet. Open the calendar and point {horseName} at a race yourself.</p>
      )}
      {data && !missing.length && eligible.length > 0 && (
        <SuggestionGroup
          title="Eligible"
          items={eligible}
          keepFixes={false}
          horseId={horseId}
          currentAge={currentAge}
          pointed={pointed}
          onPoint={(id) => setPointed((list) => [...list, id])}
        />
      )}
      {data && !missing.length && unclear.length > 0 && (
        <SuggestionGroup
          title="Eligibility unclear"
          note="These stay listed. A missing profile detail is one tap away."
          items={unclear}
          keepFixes
          horseId={horseId}
          currentAge={currentAge}
          pointed={pointed}
          onPoint={(id) => setPointed((list) => [...list, id])}
        />
      )}
      {data && !missing.length && eligible.length === 0 && unclear.length > 0 && (
        <p className="nom-lead">Nothing is a clear fit until the missing detail is on the profile.</p>
      )}
    </section>
  );
}
