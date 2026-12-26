import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PublicFooter from "../components/PublicFooter";
import { PublicAmbient } from "../components/PublicHeader";
import Brand from "../components/Brand";
import ThemeSwitch from "../components/ThemeSwitch";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import { loadSharedFoalingTracker, loadSharedFoalingTrackerByToken } from "./api";
import { formatDay } from "./dates";
import { isSchemaPending } from "./errors";
import { showWhen } from "./format";
import { countdownLabel, parseTracker, type SharedFoalingMare, type SharedFoalingStable } from "./foalingShare";
import SchemaNotice from "./SchemaNotice";
import "./reproduction.css";
import "../pages/landing.css";

function statusLabel(status: string) {
  if (status === "in_foal") return "In foal";
  if (status === "foal_watch") return "Foal watch";
  if (status === "foaled") return "Foaled";
  return status.replace(/_/g, " ") || "Watching";
}

function MareCard({ mare }: { mare: SharedFoalingMare }) {
  const countdown = countdownLabel(mare.daysUntilFoaling, mare.pregnancyStatus || mare.status);
  return (
    <article className="rp-card gx-glass rp-share-mare-card">
      <div className="rp-share-mare-head">
        {mare.marePhotoUrl ? (
          <img className="rp-share-mare-photo" src={mare.marePhotoUrl} alt="" />
        ) : (
          <div className="rp-share-mare-photo is-empty" aria-hidden="true" />
        )}
        <div>
          <h3>{mare.horseName}</h3>
          <p className="rp-muted">
            {statusLabel(mare.pregnancyStatus || mare.status)}
            {mare.recipIdentifier ? ` · Recip ${mare.recipIdentifier}` : ""}
            {mare.collarNumber ? ` · Collar ${mare.collarNumber}` : ""}
          </p>
          {countdown ? <span className={`rp-pill${mare.daysUntilFoaling != null && mare.daysUntilFoaling <= 10 ? " is-warn" : " is-ok"}`}>{countdown}</span> : null}
        </div>
      </div>
      <dl className="rp-schedule-facts">
        <div><dt>Stallion</dt><dd>{mare.stallionName || "Stallion not set yet"}</dd></div>
        <div><dt>Day 320</dt><dd>{mare.day320Date ? formatDay(mare.day320Date) : "Not set"}</dd></div>
        <div><dt>Expected foaling</dt><dd>{mare.expectedFoalingDate ? formatDay(mare.expectedFoalingDate) : "Not set"}</dd></div>
      </dl>
      {mare.photoCheckins.length ? (
        <section className="rp-share-section">
          <h4>Photo check-ins</h4>
          <ul className="rp-list">
            {mare.photoCheckins.map((item) => (
              <li key={item.id} className="rp-share-checkin">
                <div className="rp-share-checkin-photos">
                  {item.marePhotoUrl ? <img src={item.marePhotoUrl} alt={`${mare.horseName} mare check-in`} /> : null}
                  {item.bagPhotoUrl ? <img src={item.bagPhotoUrl} alt={`${mare.horseName} bag check-in`} /> : null}
                </div>
                <p>
                  {item.udderStage || item.bagReadiness || "Check-in"}
                  {item.checkedInAt ? ` · ${showWhen(item.checkedInAt)}` : ""}
                </p>
                {item.notes ? <p className="rp-muted">{item.notes}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {mare.reminders.length ? (
        <section className="rp-share-section">
          <h4>Upcoming reminders</h4>
          <ul className="rp-list">
            {mare.reminders.map((item) => (
              <li key={item.id} className="rp-row">
                <div>
                  <strong>{item.title}</strong>
                  <p className="rp-muted">{showWhen(item.dueAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {mare.camera ? (
        <section className="rp-share-section">
          <h4>Camera</h4>
          {mare.camera.latestFrameUrl ? <img className="rp-share-camera" src={mare.camera.latestFrameUrl} alt={`${mare.horseName} stall camera`} /> : null}
          <p className="rp-muted">
            {mare.camera.watchState || "Watching"}
            {mare.camera.observedAt ? ` · ${showWhen(mare.camera.observedAt)}` : ""}
          </p>
        </section>
      ) : null}
    </article>
  );
}

function StableBlock({ stable }: { stable: SharedFoalingStable }) {
  return (
    <section className="rp-share-stable">
      <header>
        <p className="rp-kicker">{stable.barnContact.name}</p>
        <h2>{stable.stableName}</h2>
        {stable.note ? <p className="rp-share-note">{stable.note}</p> : null}
      </header>
      {stable.mares.length === 0 ? <p className="rp-muted">No mares are on this tracker yet.</p> : stable.mares.map((mare) => <MareCard key={mare.mareId} mare={mare} />)}
    </section>
  );
}

export default function SharedFoalingTracker() {
  const { token = "" } = useParams();
  const { user, loading } = useAuth();
  const [stables, setStables] = useState<SharedFoalingStable[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [schema, setSchema] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token && loading) return;
    const controller = new AbortController();
    const load = token
      ? loadSharedFoalingTrackerByToken(token, controller.signal)
      : user
        ? loadSharedFoalingTracker(controller.signal)
        : Promise.reject(new ApiError(401, "Sign in to see your Foaling Tracker."));
    load
      .then((body) => {
        setStables(parseTracker(body).stables);
        setMissing(false);
        setNeedsLogin(false);
        setSchema(false);
        setError("");
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        if (isSchemaPending(reason)) setSchema(true);
        else if (reason instanceof ApiError && reason.status === 404) setMissing(true);
        else if (!token && reason instanceof ApiError && reason.status === 401) setNeedsLogin(true);
        else setError(reason instanceof Error ? reason.message : "This Foaling Tracker couldn't be loaded.");
      });
    return () => controller.abort();
  }, [token, user, loading]);

  return (
    <div className="rp-share gx-layer">
      <PublicAmbient />
      <header className="rp-share-bar gx-glass">
        <Link className="rp-share-brand" to={user ? "/dashboard" : "/"} aria-label="Stayblz">
          <Brand />
          <span>STAYBLZ</span>
        </Link>
        <div className="rp-actions">
          <ThemeSwitch />
          {user ? <Link className="rp-btn" to="/dashboard">Dashboard</Link> : <Link className="rp-btn" to="/login">Log in</Link>}
        </div>
      </header>
      <article className="rp-share-card gx-glass rp-share-tracker">
        <p className="rp-kicker">Read-only</p>
        <h1>Foaling Tracker</h1>
        {schema ? <SchemaNotice /> : null}
        {missing ? (
          <>
            <h2>This Foaling Tracker is no longer available</h2>
            <p>The link may have been turned off by the barn. Ask them for a new share if you still need updates.</p>
          </>
        ) : null}
        {needsLogin ? (
          <>
            <h2>Sign in to see your mares</h2>
            <p>Your barn can also send a private Foaling Tracker link that works without signing in.</p>
            <Link className="rp-btn is-primary" to="/login">Log in</Link>
          </>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        {!stables && !missing && !needsLogin && !schema && !error ? <p>Loading Foaling Tracker…</p> : null}
        {stables && stables.length === 0 ? <p>No mares are shared with you yet.</p> : null}
        {stables?.map((stable) => <StableBlock key={stable.stableId || stable.stableName} stable={stable} />)}
      </article>
      <PublicFooter />
    </div>
  );
}
