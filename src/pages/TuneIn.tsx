import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { loadLiveBroadcasts } from "../tv/liveBroadcasts";
import { entriesHref, readTuneIn, tuneInDestination } from "../racing/tuneIn";
import "./tune-in.css";

/**
 * Opens a followed horse's race. If that track is live on Stayblz TV, go watch.
 * Otherwise open Entries & Results on that race, with the horse highlighted.
 */
export default function TuneIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const race = readTuneIn(params);

  useEffect(() => {
    if (!race) return;
    let live = true;
    loadLiveBroadcasts({ force: true })
      .then((broadcasts) => {
        if (!live) return;
        navigate(tuneInDestination(race, broadcasts), { replace: true });
      })
      .catch(() => {
        if (!live) return;
        navigate(entriesHref(race), { replace: true });
      });
    return () => {
      live = false;
    };
  }, [navigate, race?.date, race?.slug, race?.race, race?.horse]);

  if (!race) {
    return (
      <div className="tune-in">
        <h1>Tune in</h1>
        <p>This race link is missing the date, track, race, or horse. Open My racing to find the horse.</p>
        <Link className="tune-in-btn" to="/my-racing">
          Back to My racing
        </Link>
      </div>
    );
  }

  return (
    <div className="tune-in" role="status">
      <h1>Tune in</h1>
      <p>
        {race.horse} · Race {race.race} · {race.name}
      </p>
      <p>Opening the race…</p>
      <Link className="tune-in-btn" to={entriesHref(race)}>
        See the entries
      </Link>
    </div>
  );
}
