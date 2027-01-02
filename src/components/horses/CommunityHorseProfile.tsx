import { useState, type ReactNode } from "react";
import { OWNERSHIP_DISCLAIMER } from "../../care/api";
import "../community/community-glass.css";
import "../../care/care.css";
import "./community-horse.css";
import type { CommunityHorseView } from "./communityHorseModel";
import AboutTheSire from "./AboutTheSire";
import HorsePedigreeLine, { PedigreeFactValue } from "../../horses/HorsePedigreeLine";
import type { PedigreeHrefs } from "../../share/pedigreeLinks";

export default function CommunityHorseProfile({
  view,
  actions,
  banner,
  loading = false,
  racePending = false,
  pedigreeLinks,
}: {
  view: CommunityHorseView | null;
  actions?: ReactNode;
  banner?: ReactNode;
  loading?: boolean;
  racePending?: boolean;
  /** Public /h pages pass links so Sire, Dam, and Dam's Sire open their own pages. */
  pedigreeLinks?: PedigreeHrefs | null;
}) {
  const [active, setActive] = useState(0);
  const [broken, setBroken] = useState<string | null>(null);

  if (loading || !view) {
    return (
      <div className="cm cm-horse-page ch-profile" role="status" aria-label="Loading this horse">
        <section className="cm-horse-hero gx-glass cm-horse-skel" aria-hidden="true">
          <p className="care-kicker">Loading this horse…</p>
          <span className="cm-sk cm-horse-skel-photo" />
          <span className="cm-sk cm-horse-skel-title" />
          <span className="cm-sk cm-horse-skel-line" />
        </section>
      </div>
    );
  }

  const photos = view.photos.filter((photo) => photo.url && photo.url !== broken);
  const current = photos[active] ?? photos[0] ?? null;
  const showPhoto = !!current;

  return (
    <div className="cm cm-horse-page ch-profile">
      {banner}
      <section className="cm-horse-hero gx-glass">
        <div className="cm-gallery">
          {showPhoto ? (
            <div className="cm-gallery-main" aria-hidden={photos.length === 1 ? undefined : true}>
              <img src={current.url} alt={current.label} onError={() => setBroken(current.url)} />
              {photos.length > 1 && <span className="cm-photo-count">{active + 1} / {photos.length}</span>}
            </div>
          ) : (
            <div className="ch-gallery-empty" aria-hidden="true">
              {initials(view.name)}
            </div>
          )}
          {photos.length > 1 && (
            <div className="cm-thumbs" role="list">
              {photos.map((photo, index) => (
                <button
                  key={photo.url}
                  type="button"
                  role="listitem"
                  className={index === active ? "is-active" : undefined}
                  onClick={() => setActive(index)}
                  aria-label={`Show photo ${index + 1}`}
                >
                  <img src={photo.url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="cm-horse-identity">
          <div className="cm-horse-identity-top">
            <span className="cm-tag">{view.badge}</span>
          </div>
          <div className="cm-horse-title">
            <h1>{view.name}</h1>
          </div>
          <HorsePedigreeLine horse={view} links={pedigreeLinks} wrap />
          {view.subtitle ? <p className="cm-horse-sub">{view.subtitle}</p> : null}
          {actions ? <div className="ch-actions">{actions}</div> : null}
          <p className="care-badge is-muted">Unverified</p>
          <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
        </div>
        <div className="cm-horse-hero-metrics">
          <dl className="cm-big-stats">
            <div>
              <dt>Starts</dt>
              <dd>{view.starts == null ? "—" : view.starts}</dd>
            </div>
            <div>
              <dt>Record</dt>
              <dd>{view.record}</dd>
            </div>
            <div>
              <dt>Win rate</dt>
              <dd>{view.winRate}</dd>
            </div>
            <div className="is-wide">
              <dt>Earnings</dt>
              <dd>{view.earnings}</dd>
            </div>
          </dl>
          {view.inTheMoney != null ? (
            <div className="cm-itm" aria-label={`In the money ${view.inTheMoney}% of starts`}>
              <span>In the money</span>
              <span className="cm-meter"><span style={{ width: `${view.inTheMoney}%` }} /></span>
              <strong>{view.inTheMoney}%</strong>
            </div>
          ) : view.starts === 0 || view.starts == null ? (
            <p className="cm-muted">In the money —</p>
          ) : null}
        </div>
        <div className="ch-source">
          <small>{view.sourceLabel}</small>
          <strong>{view.sourceName}</strong>
        </div>
      </section>

      {view.workouts.length > 0 && (
        <section className="cm-card gx-glass" aria-labelledby="ch-workouts">
          <h2 id="ch-workouts">Workouts</h2>
          <div className="ch-workouts">
            {view.workouts.map((work) => (
              <div key={work.id} className="ch-workout">
                <span>
                  <strong>{work.track}</strong>
                  <small>{work.dateLabel}</small>
                </span>
                <span>
                  {work.distance}
                  <small>{work.note || "Workout"}</small>
                </span>
                <strong>{work.time}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      {view.facts.length > 0 && (
        <section className="cm-card gx-glass" id="horse-details">
          <h2>Details</h2>
          <dl className="cm-facts">
            {view.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>
                  {pedigreeLinks && (fact.label === "Sire" || fact.label === "Dam" || fact.label === "Dam Sire") ? (
                    <PedigreeFactValue
                      value={fact.value}
                      href={fact.label === "Sire" ? pedigreeLinks.sire : fact.label === "Dam" ? pedigreeLinks.dam : pedigreeLinks.damSire}
                      label={fact.label === "Dam Sire" ? "Dam's sire" : fact.label}
                    />
                  ) : (
                    fact.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {sireName(view) ? <AboutTheSire sireName={sireName(view)} breed={breedFrom(view)} /> : null}

      <div className="ch-layout">
        <div className="ch-main">
          <section className="cm-card gx-glass" aria-labelledby="cm-history">
            <div className="cm-card-head">
              <h2 id="cm-history">Performance history</h2>
              {view.lastRaceLabel ? <small className="cm-muted">{view.lastRaceLabel}</small> : null}
            </div>
            {view.races.length ? (
              <div className="cm-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Race</th>
                      <th scope="col">Track</th>
                      <th scope="col">Dist.</th>
                      <th scope="col">Surface</th>
                      <th scope="col">Finish</th>
                      <th scope="col" className="is-num">Earnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.races.map((race) => (
                      <tr key={race.id}>
                        <td className="is-mono">{race.dateLabel}</td>
                        <th scope="row">
                          {race.raceName}
                          <small>{race.raceMeta}</small>
                          {(race.chartHref || race.videoHref) && (
                            <span className="ch-race-links">
                              {race.chartHref ? <a className="ch-race-link" href={race.chartHref}>Chart</a> : null}
                              {race.videoHref ? <a className="ch-race-link" href={race.videoHref} target="_blank" rel="noreferrer">{race.videoLabel || "Video"}</a> : null}
                            </span>
                          )}
                        </th>
                        <td>{race.track}</td>
                        <td>{race.distance}</td>
                        <td>{race.surface}</td>
                        <td>
                          <span className={`cm-pos${race.finish === 1 ? " is-win" : race.finish && race.finish <= 3 ? " is-place" : ""}`}>
                            {race.finishLabel}
                          </span>
                        </td>
                        <td className="is-num is-mono">{race.earnings}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : racePending ? (
              <p className="ch-empty" role="status">Loading race history…</p>
            ) : (
              <p className="ch-empty">No finished races are on the public record for {view.name} yet.</p>
            )}
          </section>
        </div>
        <aside className="ch-side">
          {view.about || view.peakFigure != null ? (
            <section className="cm-card gx-glass">
              <h2>About {view.name}</h2>
              {view.about ? <p className="cm-prose">{view.about}</p> : null}
              {view.peakFigure != null ? <p className="cm-prose">Peak figure {view.peakFigure}</p> : null}
            </section>
          ) : null}
          <section className="cm-card gx-glass ch-race-data" aria-labelledby="ch-race-data">
            <h2 id="ch-race-data">Race data</h2>
            {view.upcoming.length ? (
              <dl className="cm-facts">
                {view.upcoming.map((fact) => (
                  <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
                ))}
              </dl>
            ) : racePending ? (
              <p role="status">Loading race data…</p>
            ) : (
              <p>No upcoming race entry is on file for {view.name}.</p>
            )}
            {view.peakFigure != null ? <p>Peak figure {view.peakFigure}</p> : null}
            {view.raceContext ? <p>{view.raceContext}</p> : <p>Public racing figures appear here when a stored record is available.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function sireName(view: CommunityHorseView): string {
  return view.facts.find((fact) => fact.label === "Sire")?.value.trim() ?? "";
}

function breedFrom(view: CommunityHorseView): string {
  return view.facts.find((fact) => fact.label === "Breed")?.value.trim() ?? "";
}

function initials(name: string): string {
  return (
    name
      .replace(/\s*\([^)]*\)\s*$/, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase() || "?"
  );
}
