import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { horseFieldHref } from "../components/community/horseField";
import { ApiError, nominationsApi, type Suggestion, type Suggestions } from "./api";
import { LoadState } from "./ui";
import "./nominations.css";

function RaceOffer({
  horseId,
  item,
  pointed,
  onPoint,
}: {
  horseId: string;
  item: Suggestion;
  pointed: boolean;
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
      {item.reasons.map((reason) => (
        <p key={reason} className="nom-reason">
          {reason}
        </p>
      ))}
      {item.fixes.map((fix) => (
        <Link key={`${fix.field}-${fix.label}`} className="nom-btn nom-btn-quiet" to={horseFieldHref(fix.horseId, fix.field)}>
          {fix.label}
        </Link>
      ))}
      {pointed ? (
        <p className="nom-state is-paid">Pointed at this race</p>
      ) : (
        <button type="button" className="nom-btn" onClick={() => void point()} disabled={busy}>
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

/** Eligible races, plus an Eligibility unclear group that stays visible. */
export default function SuggestedRaces({ horseId, horseName }: { horseId: string; horseName: string }) {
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
        if (reason instanceof ApiError && reason.status === 404) setHidden(true);
        else setError(reason instanceof ApiError ? reason.message : "Suggestions couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  if (hidden) return null;
  const empty = data && data.eligible.length === 0 && data.unclear.length === 0;

  return (
    <section className="nom nom-section cm-card gx-glass" id="suggested-races" aria-labelledby="nom-suggest-title">
      <h2 id="nom-suggest-title">Suggested races</h2>
      <p className="nom-lead">From {horseName}'s profile. Nothing here asks you to type the horse again.</p>
      <LoadState loading={!data && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {empty && (
        <p className="nom-lead">No race suggestions yet. Open the calendar and point {horseName} at a race yourself.</p>
      )}
      {data && data.eligible.length > 0 && (
        <>
          <h3 className="nom-sub">Eligible</h3>
          <ul className="nom-list">
            {data.eligible.map((item) => (
              <RaceOffer key={item.raceId} horseId={horseId} item={item} pointed={pointed.includes(item.raceId)} onPoint={(id) => setPointed((list) => [...list, id])} />
            ))}
          </ul>
        </>
      )}
      {data && data.unclear.length > 0 && (
        <>
          <h3 className="nom-sub">Eligibility unclear</h3>
          <p className="nom-lead">These stay listed. A missing profile detail is one tap away.</p>
          <ul className="nom-list">
            {data.unclear.map((item) => (
              <RaceOffer key={item.raceId} horseId={horseId} item={item} pointed={pointed.includes(item.raceId)} onPoint={(id) => setPointed((list) => [...list, id])} />
            ))}
          </ul>
        </>
      )}
      {data && data.eligible.length === 0 && data.unclear.length > 0 && (
        <p className="nom-lead">Nothing is a clear fit until the missing detail is on the profile.</p>
      )}
    </section>
  );
}
