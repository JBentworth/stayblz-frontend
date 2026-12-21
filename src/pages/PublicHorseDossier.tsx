import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import ClaimValuePanel from "../claim-value/ClaimValuePanel";
import HorseCatalogLink from "../share/HorseCatalogLink";
import { displayDistance, displaySex, resolveBreed } from "../share/horseDisplay";
import { finishField, type HorseHistoryRace, type HorsePhoto } from "../share/horseHistory";
import type { HorseDossier } from "../share/horseDossier";
import { HorseHeaderPhoto } from "./PublicHorseHistory";

function dayLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { month: "short", day: "numeric", year: "numeric" });
  return value;
}

function moneyOrBlank(value: string): string {
  return value && value !== "$0" ? value : "";
}

export default function PublicHorseDossier({
  id,
  dossier,
  photo,
}: {
  id: string;
  dossier: HorseDossier;
  photo: HorsePhoto | null;
}) {
  const breed = resolveBreed({
    storedBreed: dossier.breed,
    distance: dossier.upcoming[0]?.distance || dossier.races[0]?.distance,
    raceClass: dossier.upcoming[0]?.raceClass || dossier.races[0]?.raceClass,
    track: dossier.upcoming[0]?.track || dossier.races[0]?.track,
    sire: dossier.sire,
  }) || dossier.breed;
  const facts = [breed, displaySex(dossier.sex), dossier.age ? `${dossier.age} yrs` : dossier.foalYear ? `Foaled ${dossier.foalYear}` : "", dossier.color]
    .filter(Boolean)
    .join(" · ");
  const pedigree = [dossier.sire, dossier.dam && `× ${dossier.dam}`, dossier.damSire && `(${dossier.damSire})`].filter(Boolean).join(" ");
  const stats = [
    ["Starts", dossier.starts],
    ["Wins", dossier.wins],
    ["2nd", dossier.places],
    ["3rd", dossier.shows],
    ["Earnings", moneyOrBlank(dossier.earnings)],
    ["Per start", moneyOrBlank(dossier.earningsPerStart)],
  ].filter(([, value]) => value);
  const people = [
    ["Trainer", dossier.trainer],
    ["Jockey", dossier.jockey],
    ["Owner", dossier.owner],
    ["Breeder", dossier.breeder],
  ].filter(([, value]) => value);

  return (
    <div className="ph ph-wide">
      <article className="ph-card gx-glass ph-hero-wide" aria-label={dossier.name}>
        <div className="ph-hero">
          <HorseHeaderPhoto name={dossier.name} initials={dossier.name.slice(0, 2).toUpperCase()} photo={photo} />
          <div className="ph-id">
            <span className="ph-kicker is-race">Horse profile</span>
            <h1>{dossier.name}</h1>
            {facts ? <p>{facts}</p> : null}
            {pedigree ? <p>{pedigree}</p> : null}
            {dossier.bestClass ? <p>Best class on file: {dossier.bestClass}</p> : null}
            <div className="ph-hero-links">
              {dossier.catalog ? <Link className="ph-quiet" to={dossier.catalog.href}>{dossier.catalog.title}</Link> : <HorseCatalogLink name={dossier.name} className="ph-quiet" />}
            </div>
          </div>
        </div>
        {stats.length ? (
          <dl className="ph-stats ph-stats-wide">
            {stats.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        ) : null}
      </article>

      <div className="ph-grid">
        <div className="ph-stack">
          <section className="ph-card gx-glass" aria-labelledby="ph-pedigree">
            <p className="ph-kicker">Pedigree</p>
            <h2 id="ph-pedigree">Sire, dam, and dam sire</h2>
            {dossier.sire || dossier.dam || dossier.damSire ? (
              <dl className="ph-claim-grid">
                {dossier.sire ? <div className="ph-fact"><dt>Sire</dt><dd>{dossier.sire}</dd></div> : null}
                {dossier.dam ? <div className="ph-fact"><dt>Dam</dt><dd>{dossier.dam}</dd></div> : null}
                {dossier.damSire ? <div className="ph-fact"><dt>Dam sire</dt><dd>{dossier.damSire}</dd></div> : null}
              </dl>
            ) : (
              <p className="ph-quiet-note">Pedigree is not on file.</p>
            )}
          </section>
          <section className="ph-card gx-glass" aria-labelledby="ph-people">
            <p className="ph-kicker">Connections</p>
            <h2 id="ph-people">Trainer and race connections</h2>
            {people.length ? (
              <dl className="ph-claim-grid">
                {people.map(([label, value]) => (
                  <div className="ph-fact" key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            ) : (
              <p className="ph-quiet-note">Connections are not on file.</p>
            )}
          </section>
        </div>
        {dossier.years.length ? (
          <section className="ph-card gx-glass" aria-labelledby="ph-years">
            <p className="ph-kicker">Record</p>
            <h2 id="ph-years">Year by year</h2>
            <div className="ph-table-wrap">
              <table className="ph-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Starts</th>
                    <th>1st</th>
                    <th>2nd</th>
                    <th>3rd</th>
                    <th>Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {dossier.years.map((row) => (
                    <tr key={row.year}>
                      <td>{row.year}</td>
                      <td>{row.starts}</td>
                      <td>{row.wins}</td>
                      <td>{row.places}</td>
                      <td>{row.shows}</td>
                      <td>{row.earnings || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="ph-card gx-glass">
            <p className="ph-kicker">Record</p>
            <h2>Year by year</h2>
            <p className="ph-quiet-note">Yearly starts are not on file.</p>
          </section>
        )}
      </div>

      {dossier.upcoming.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-upcoming">
          <p className="ph-kicker">Entries</p>
          <h2 id="ph-upcoming">Upcoming entries</h2>
          <RaceTable races={dossier.upcoming} upcoming />
        </section>
      ) : null}

      <section className="ph-card gx-glass" aria-labelledby="ph-history">
        <p className="ph-kicker">Race record</p>
        <h2 id="ph-history">Race history</h2>
        {dossier.videoCoverageNote ? <p className="ph-quiet-note">{dossier.videoCoverageNote}</p> : null}
        {dossier.races.length ? <RaceTable races={dossier.races} /> : <p className="ph-quiet-note">No past races on file yet.</p>}
      </section>

      <div className="ph-grid">
        <section className="ph-card gx-glass">
          <ClaimValuePanel id={id} summary />
        </section>
        <section className="ph-card gx-glass" aria-labelledby="ph-sales">
          <p className="ph-kicker">Sales</p>
          <h2 id="ph-sales">Auction history</h2>
          {dossier.sales.length ? (
            <ul className="ph-plain-list">
              {dossier.sales.map((sale, index) => (
                <li key={`${sale.sale}-${sale.hip}-${index}`}>
                  {[sale.sale, sale.date && dayLabel(sale.date), sale.hip && `Hip ${sale.hip}`, sale.status, sale.price, sale.consignor && `Consignor ${sale.consignor}`]
                    .filter(Boolean)
                    .join(" · ")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="ph-quiet-note">No public auction sale is on file.</p>
          )}
        </section>
      </div>

      <section className="ph-card gx-glass" aria-labelledby="ph-works">
        <p className="ph-kicker">Workouts</p>
        <h2 id="ph-works">Recent works</h2>
        {dossier.workouts.length ? (
          <div className="ph-table-wrap">
            <table className="ph-table">
              <thead>
                <tr><th>Date</th><th>Track</th><th>Distance</th><th>Time</th></tr>
              </thead>
              <tbody>
                {dossier.workouts.map((work, index) => (
                  <tr key={`${work.date}-${work.track}-${index}`}>
                    <td>{work.date ? dayLabel(work.date) : "—"}</td>
                    <td>{work.track || "—"}</td>
                    <td>{displayDistance(work.distance) || work.distance || "—"}</td>
                    <td>{work.time || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ph-quiet-note">No workouts from the last stored period are on file.</p>
        )}
      </section>

      {dossier.photos.length || dossier.raceImages.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-photos">
          <p className="ph-kicker">Photos</p>
          <h2 id="ph-photos">Win and race images</h2>
          <div className="ph-gallery">
            {dossier.photos.map((item) => (
              <figure key={item.url}>
                <img src={item.url} alt={dossier.name} />
                {item.credit ? <figcaption>{item.credit}</figcaption> : null}
              </figure>
            ))}
            {dossier.raceImages.map((item) => (
              <figure key={item.url}>
                <img src={item.url} alt={item.title || `${dossier.name} race`} />
                <figcaption>{item.credit || "Stayblz TV"}{item.title ? ` · ${item.title}` : ""}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : (
        <section className="ph-card gx-glass" aria-labelledby="ph-photos">
          <p className="ph-kicker">Photos</p>
          <h2 id="ph-photos">Win and race images</h2>
          <p className="ph-quiet-note">No verified photo is on file for this horse.</p>
        </section>
      )}

      {dossier.produce.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-produce">
          <p className="ph-kicker">Breeding</p>
          <h2 id="ph-produce">Produce on Stayblz</h2>
          <ul className="ph-plain-list">
            {dossier.produce.map((foal) => (
              <li key={foal.href}>
                <Link to={foal.href}>{foal.name}</Link>
                {foal.year ? ` · ${foal.year}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

    </div>
  );
}

function RaceTable({ races, upcoming = false }: { races: HorseHistoryRace[]; upcoming?: boolean }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <div className="ph-table-wrap">
      <table className="ph-table ph-race-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Track</th>
            <th>Race</th>
            <th>Type</th>
            <th>{upcoming ? "Status" : "Finish"}</th>
            <th>Trip</th>
            <th>Jockey</th>
            <th>Replay</th>
          </tr>
        </thead>
        <tbody>
          {races.map((race) => (
            <tr key={race.id}>
              <td data-label="Date">{race.date ? dayLabel(race.date) : "—"}</td>
              <td data-label="Track">{race.track || "—"}</td>
              <td data-label="Race">{race.raceNumber != null ? `Race ${race.raceNumber}` : "—"}</td>
              <td data-label="Type">{race.raceClass || "—"}</td>
              <td data-label={upcoming ? "Status" : "Finish"}>{upcoming ? (race.status === "scratched" ? "Scratched" : "Entered") : finishField(race) || "—"}</td>
              <td data-label="Trip">{[displayDistance(race.distance), race.surface].filter(Boolean).join(" ") || "—"}</td>
              <td data-label="Jockey">{race.jockey || "—"}</td>
              <td data-label="Replay">
                {race.video ? (
                  playing === race.id ? (
                    <button type="button" className="ph-quiet" onClick={() => setPlaying(null)}>Close</button>
                  ) : (
                    <button type="button" className="ph-quiet" onClick={() => setPlaying(race.id)}>{race.video.badge}</button>
                  )
                ) : (
                  <span aria-hidden="true">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {playing ? (
        <div className="ph-player">
          <iframe
            src={races.find((race) => race.id === playing)?.video?.embedUrl}
            title={races.find((race) => race.id === playing)?.video?.title || "Race replay"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : null}
    </div>
  );
}
