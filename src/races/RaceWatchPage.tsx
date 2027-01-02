import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { fmtDay, fmtTime } from "../appTime";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import SaddleTowel from "../components/SaddleTowel";
import StayblzBriefLoader from "../ai/StayblzBriefLoader";
import usePublicMotion from "../components/usePublicMotion";
import {
  decodeRaceId,
  finishLabel,
  loadRaceWatch,
  profileHref,
  purseLabel,
  youtubeRaceEmbedUrl,
  type RaceWatch,
} from "./raceVideoApi";
import "../components/layout-glass.css";
import "../pages/landing.css";
import "../pages/faq.css";
import "./race-replays.css";

export default function RaceWatchPage() {
  const { user } = useAuth();
  const { raceId: rawId = "" } = useParams();
  const location = useLocation();
  const raceId = decodeRaceId(rawId);
  const [race, setRace] = useState<RaceWatch | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setPhase("loading");
    setRace(null);
    loadRaceWatch(raceId, { search: location.search, state: location.state, signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setRace(body);
        setPhase(body ? "ready" : "missing");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPhase("error");
      });
    return () => controller.abort();
  }, [raceId, location.search, location.state, attempt]);

  const title = race
    ? `${race.track} · Race ${race.raceNumber ?? ""}`.trim()
    : "Race replay";

  const body = (
    <div className="rx-watch">
      {phase === "loading" ? <StayblzBriefLoader compact compactLabel="Loading this race…" /> : null}
      {phase === "error" ? (
        <section className="rx-card gx-glass" role="alert">
          <h1>This race couldn't be loaded</h1>
          <p>Stayblz couldn't read the race just now.</p>
          <button type="button" className="rx-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </section>
      ) : null}
      {phase === "missing" ? (
        <section className="rx-card gx-glass">
          <h1>This race isn't on file</h1>
          <p>The link may be old, or the result isn't stored yet.</p>
        </section>
      ) : null}
      {phase === "ready" && race ? <RaceWatchBody race={race} title={title} /> : null}
    </div>
  );

  if (user) return body;
  return <GuestShell>{body}</GuestShell>;
}

function RaceWatchBody({ race, title }: { race: RaceWatch; title: string }) {
  const video = race.video;
  const embed = video ? youtubeRaceEmbedUrl(video) : "";
  const facts = [
    race.date ? fmtDay(race.date) : "",
    race.raceNumber != null ? `Race ${race.raceNumber}` : "",
    race.postTime ? fmtTime(race.postTime) : "",
    race.raceType || race.raceName,
    race.distance,
    race.surface,
    purseLabel(race.purse),
    race.horseFinish != null ? finishLabel(race.horseFinish, race.fieldSize) : "",
  ].filter(Boolean);
  const fieldMissing = race.runners.length === 0;

  return (
    <>
      <header className="rx-watch-head">
        <p className="rx-kicker">Race replay</p>
        <h1>{title}</h1>
        {facts.length ? <p className="rx-watch-facts">{facts.join(" · ")}</p> : null}
      </header>

      <section className="rx-player gx-glass" aria-label="Race replay">
        {video && embed ? (
          <iframe
            className="rx-embed"
            src={embed}
            title={video.title || `${race.track} Race ${race.raceNumber ?? ""} replay`.trim()}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <div className="rx-no-video">
            <p>Replay not available yet</p>
          </div>
        )}
      </section>

      <section className="rx-field gx-glass" aria-labelledby="rx-field-title">
        <header className="rx-past-head">
          <p className="rx-kicker">Field</p>
          <h2 id="rx-field-title">Full field</h2>
          {!fieldMissing && race.fieldSize ? <p className="rx-count">{race.fieldSize} {race.fieldSize === 1 ? "runner" : "runners"}</p> : null}
        </header>
        {fieldMissing ? <p className="rx-note">Full field not available for this race</p> : null}
        {race.runners.length > 0 ? (
          <ol className="rx-field-list">
            {race.runners.map((runner) => {
              const href = profileHref(runner.profilePath, runner.horseName, race.code);
              return (
                <li key={`${runner.program}-${runner.horseName}`} className={runner.scratched ? "is-out" : undefined}>
                  <SaddleTowel program={runner.program || runner.postPosition} />
                  <div className="rx-field-horse">
                    {href ? (
                      <Link to={href}>{runner.horseName}</Link>
                    ) : (
                      <strong>{runner.horseName}</strong>
                    )}
                    <small>
                      {[runner.jockey, runner.trainer].filter(Boolean).join(" · ") || "Connections not on file"}
                    </small>
                    <small>
                      {[
                        runner.morningLine ? `ML ${runner.morningLine}` : "",
                        runner.scratched ? "Scratched" : "",
                      ].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                  <span className="rx-field-finish">
                    {runner.scratched ? "SCR" : finishLabel(runner.finish, null)}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}
      </section>
    </>
  );
}

function GuestShell({ children }: { children: ReactNode }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#race-main">Skip to the race</a>
      <PublicHeader />
      <main className="faq-main" id="race-main">
        <BackButton className="legal-back public-back" signedIn={false} />
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
