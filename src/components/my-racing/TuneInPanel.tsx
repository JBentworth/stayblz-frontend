import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { tuneInPath, type TuneInRace } from "../../racing/tuneIn";
import { fmtTime } from "../../appTime";
import "../../pages/tune-in.css";

type Item = {
  horse: string;
  date: string;
  track: string;
  slug: string;
  raceNumber: number;
  startUtc: string;
  code: string;
  country: string;
  timezone: string;
  watch: boolean;
};

function asRace(item: Item): TuneInRace {
  return {
    date: item.date,
    track: item.slug,
    slug: item.slug,
    race: item.raceNumber,
    horse: item.horse,
    code: item.code,
    country: item.country,
    tz: item.timezone,
    name: item.track,
  };
}

function postLabel(iso: string) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "Post time not on file";
  return fmtTime(at, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

/** Upcoming races for horses this member follows. Hidden while the server flag is off. */
export default function TuneInPanel() {
  const flags = useFeatures();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!flags.raceTuneIn) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    api
      .get<{ enabled?: boolean; items?: Item[] }>("/api/my-racing/tune-in", { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setItems(body.enabled && Array.isArray(body.items) ? body.items : []);
        setError("");
        setMissing(false);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        const missing = reason instanceof ApiError && (reason.status === 404 || reason.code === "route_not_found");
        if (missing) {
          setItems([]);
          setError("");
          setMissing(true);
          return;
        }
        setMissing(false);
        setItems([]);
        setError(
          reason instanceof ApiError && (reason.status === 503 || reason.code === "schema_pending")
            ? "Tune-in isn't ready yet."
            : "Tune-in races couldn't be loaded.",
        );
      });
    return () => controller.abort();
  }, [flags.raceTuneIn]);

  if (!flags.raceTuneIn || missing) return null;
  if (items === null) {
    return (
      <section className="tune-in-panel gx-glass" aria-label="Tune in">
        <h2>Tune in</h2>
        <p>Checking horses you follow…</p>
      </section>
    );
  }
  if (error) {
    return (
      <section className="tune-in-panel gx-glass" aria-label="Tune in">
        <h2>Tune in</h2>
        <p>{error}</p>
        <Link className="tune-in-btn" to="/stayblz-data">
          Open Entries &amp; Results
        </Link>
      </section>
    );
  }
  if (!items.length) {
    return (
      <section className="tune-in-panel gx-glass" aria-label="Tune in">
        <h2>Tune in</h2>
        <p>No followed horse has a race with a posted start still ahead. Entries stay on Entries &amp; Results.</p>
        <Link className="tune-in-btn" to="/stayblz-data">
          Open Entries &amp; Results
        </Link>
      </section>
    );
  }
  return (
    <section className="tune-in-panel gx-glass" aria-label="Tune in">
      <h2>Tune in</h2>
      <p>Horses you follow that are entered to race. A reminder arrives 10 minutes before post.</p>
      <ul className="tune-in-list">
        {items.map((item) => (
          <li key={`${item.horse}-${item.date}-${item.raceNumber}`} className="tune-in-card">
            <span>
              <strong>{item.horse}</strong>
              <small>
                {item.track} · Race {item.raceNumber} · {postLabel(item.startUtc)}
              </small>
            </span>
            <Link className="tune-in-btn" to={tuneInPath(asRace(item))}>
              {item.watch ? "Watch race" : "See entries"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
