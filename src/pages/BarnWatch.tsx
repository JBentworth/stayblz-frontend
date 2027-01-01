import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import ActiveAlertBanner from "../barn-watch/ActiveAlertBanner";
import CameraPlayer from "../barn-watch/CameraPlayer";
import WatchAlertsPanel from "../barn-watch/WatchAlertsPanel";
import WhoCanWatch from "../barn-watch/WhoCanWatch";
import { listBarnCameras } from "../barn-watch/api";
import { cameraBadge } from "../barn-watch/parse";
import type { BarnCamera } from "../barn-watch/types";
import { StayblzLoading } from "../components/StartupLoader";
import { useWorkspace } from "../workspace";
import "../barn-watch/barn-watch.css";
import "../components/stable-glass.css";

export default function BarnWatch() {
  const { cameraId } = useParams();
  const [params] = useSearchParams();
  const { active, stables, select } = useWorkspace();
  const invitedBarn = params.get("barn") ?? "";
  const barnId = invitedBarn || active?.id || "";
  const barn = stables.find((row) => row.id === barnId) ?? active;
  const [cameras, setCameras] = useState<BarnCamera[] | null>(null);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [reload, setReload] = useState(0);
  const owner = barn?.role === "owner";

  useEffect(() => {
    const previous = document.title;
    document.title = "Barn Watch · Stayblz";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (invitedBarn && stables.some((row) => row.id === invitedBarn) && active?.id !== invitedBarn) select(invitedBarn);
  }, [invitedBarn, stables, active?.id, select]);

  useEffect(() => {
    if (!barnId) return;
    const controller = new AbortController();
    setError("");
    setUnavailable(false);
    setCameras(null);
    void listBarnCameras(barnId, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setCameras(rows);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError && (caught.status === 404 || caught.status === 403)) {
          setUnavailable(true);
          return;
        }
        setError(caught instanceof Error ? caught.message : "The cameras could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, reload]);

  const camera = cameras?.find((row) => row.id === cameraId) ?? null;
  const barnName = useMemo(() => barn?.name ?? "this barn", [barn?.name]);

  if (!barnId) {
    return (
      <div className="overview sg-page bw-page">
        <header className="bw-head">
          <p className="bw-kicker">My Barn</p>
          <h1>Barn Watch</h1>
        </header>
        <section className="gx-glass bw-empty">
          <p>Open a barn, or use a Barn Watch invite, to see the cameras.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="overview sg-page bw-page">
      <header className="bw-head">
        <p className="bw-kicker">My Barn</p>
        <h1>Barn Watch</h1>
        <p className="bw-lead">Live cameras for {barnName}.</p>
      </header>

      {!unavailable && barnId ? <ActiveAlertBanner barnId={barnId} /> : null}

      {unavailable && (
        <section className="gx-glass bw-empty">
          <p>Barn Watch isn't available for this barn.</p>
          <Link className="bw-btn-quiet" to="/workspace">
            Back to workspace
          </Link>
        </section>
      )}

      {!unavailable && error && (
        <section className="gx-glass bw-error" role="alert">
          <p>{error}</p>
          <button type="button" className="bw-btn" onClick={() => setReload((n) => n + 1)}>
            Try again
          </button>
        </section>
      )}

      {!unavailable && !error && cameras === null && <StayblzLoading label="Loading cameras…" />}

      {!unavailable && !error && cameras && !cameraId && cameras.length === 0 && (
        <section className="gx-glass bw-empty">
          <p>No cameras are set up for this barn yet.</p>
        </section>
      )}

      {!unavailable && !error && cameras && !cameraId && cameras.length > 0 && (
        <div className="bw-grid">
          {cameras.map((row) => {
            const badge = cameraBadge(row);
            return (
              <Link key={row.id} className="gx-glass bw-card" to={`/workspace/barn-watch/${encodeURIComponent(row.id)}`}>
                <div className="bw-card-top">
                  <h2>{row.name}</h2>
                  <span className={`bw-badge ${badge === "LIVE" ? "is-live" : badge === "TEST FEED" ? "is-test" : "is-offline"}`}>{badge}</span>
                </div>
                <div className="bw-preview">{row.status === "offline" ? "Offline" : "Open camera"}</div>
              </Link>
            );
          })}
        </div>
      )}

      {!unavailable && !error && cameras && cameraId && !camera && (
        <section className="gx-glass bw-empty">
          <p>That camera isn't on this barn.</p>
          <Link className="bw-btn-quiet bw-back" to="/workspace/barn-watch">
            All cameras
          </Link>
        </section>
      )}

      {!unavailable && !error && camera && barnId && (
        <>
          <Link className="bw-btn-quiet bw-back" to="/workspace/barn-watch">
            All cameras
          </Link>
          <CameraPlayer key={`${barnId}:${camera.id}`} barnId={barnId} camera={camera} />
        </>
      )}

      {!unavailable && !error && cameras && (
        <>
          <WatchAlertsPanel barnId={barnId} />
          {owner ? <WhoCanWatch barnId={barnId} /> : null}
        </>
      )}
    </div>
  );
}
