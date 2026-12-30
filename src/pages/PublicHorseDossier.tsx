import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import ClaimValuePanel from "../claim-value/ClaimValuePanel";
import HorseCatalogLink from "../share/HorseCatalogLink";
import { displayDistance, displaySex, resolveBreed } from "../share/horseDisplay";

import { displayTrackName, finishField, type HorseHistoryRace, type HorsePhoto } from "../share/horseHistory";
import { tripParts, type HorseDossier } from "../share/horseDossier";
import { HorseHeaderPhoto } from "./PublicHorseHistory";

function dayLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { month: "short", day: "numeric", year: "numeric" });
  return value;
}

function moneyOrBlank(value: string): string {
  return value && value !== "$0" ? value : "";
}

function pedigreeFacts(dossier: HorseDossier): [string, string][] {
  return ([
    ["Sire", dossier.sire],
    ["Dam", dossier.dam],
    ["Dam sire", dossier.damSire],
    ["Sire's sire", dossier.sireSire],
    ["Sire's dam", dossier.sireDam],
    ["Dam's dam", dossier.damDam],
  ] as [string, string][]).filter(([, value]) => value);
}

export function splitCoverage(group: { title: string; rows: { starts: number }[] }, starts: string): string {
  const covered = group.rows.reduce((sum, row) => sum + row.starts, 0);
  const total = Number(starts);
  const label = group.title.toLowerCase();
  if (!Number.isFinite(total) || total <= 0) return `${covered} finished start${covered === 1 ? "" : "s"} with a stored ${label}.`;
  const missing = Math.max(0, total - covered);
  const stored = `${covered} of ${total} finished start${total === 1 ? "" : "s"} ${covered === 1 ? "has" : "have"} a stored ${label}.`;
  if (!missing) return `${stored} Scratches and upcoming entries are not starts.`;
  return `${stored} ${missing} finished start${missing === 1 ? " has" : "s have"} no stored ${label}. Scratches and upcoming entries are not starts.`;
}

function finishLabel(race: HorseHistoryRace, upcoming: boolean): string {
  if (race.status === "scratched") return "Scratched";
  if (upcoming) return "Entered";
  if (race.finish == null && race.status !== "finished") return "Result not on file";
  return finishField(race) || "";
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
  const ageLabel = dossier.age ? `${String(dossier.age).replace(/yo$/i, "")} yrs` : "";
  const facts = [breed, displaySex(dossier.sex), ageLabel, dossier.foalYear ? `Foaled ${dossier.foalYear}` : "", dossier.color]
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
  const yearEarnings = dossier.years.some((row) => row.earnings);
  const latestStart = dossier.races.find((race) => race.finish != null)?.date || "";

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
          {pedigreeFacts(dossier).length ? (
            <section className="ph-card gx-glass" aria-labelledby="ph-pedigree">
              <p className="ph-kicker">Pedigree</p>
              <h2 id="ph-pedigree">Pedigree</h2>
              <dl className="ph-claim-grid">
                {pedigreeFacts(dossier).map(([label, value]) => (
                  <div className="ph-fact" key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </section>
          ) : null}
          {people.length ? (
            <section className="ph-card gx-glass" aria-labelledby="ph-people">
              <p className="ph-kicker">Connections</p>
              <h2 id="ph-people">Trainer and race connections</h2>
              <dl className="ph-claim-grid">
                {people.map(([label, value]) => (
                  <div className="ph-fact" key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
        {dossier.years.length ? (
          <section className="ph-card gx-glass" aria-labelledby="ph-years">
            <p className="ph-kicker">Record</p>
            <h2 id="ph-years">Year by year</h2>
            <div className="ph-table-wrap">
              <table className="ph-table ph-year-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Starts</th>
                    <th>1st</th>
                    <th>2nd</th>
                    <th>3rd</th>
                    {yearEarnings ? <th>Earnings</th> : null}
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
                      {yearEarnings ? <td>{row.earnings || "—"}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>

      {dossier.splits.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-splits">
          <p className="ph-kicker">Record</p>
          <h2 id="ph-splits">Surface, track condition, and distance</h2>
          {dossier.splits.map((group) => (
            <div key={group.title}>
              <h3 className="ph-split-title">{group.title}</h3>
              <p className="ph-quiet-note">{splitCoverage(group, dossier.starts)}</p>
              <div className="ph-table-wrap">
                <table className="ph-table ph-year-table">
                  <thead>
                    <tr><th>{group.title}</th><th>Starts</th><th>1st</th><th>2nd</th><th>3rd</th></tr>
                  </thead>
                  <tbody>
                    {group.rows.map((row) => (
                      <tr key={row.label}>
                        <td>{row.label}</td>
                        <td>{row.starts}</td>
                        <td>{row.wins}</td>
                        <td>{row.places}</td>
                        <td>{row.shows}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <section className="ph-card gx-glass" aria-labelledby="ph-speed">
        <p className="ph-kicker">Figures</p>
        <h2 id="ph-speed">Speed figures</h2>
        <p className="ph-quiet-note">{dossier.speedFigure ? `Best stored speed figure ${dossier.speedFigure}.` : "No speed figure is stored for this horse."}</p>
      </section>

      {dossier.placings.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-placings">
          <p className="ph-kicker">Stakes</p>
          <h2 id="ph-placings">Wins and stakes placings</h2>
          <ul className="ph-plain-list">
            {dossier.placings.map((row) => (
              <li key={`${row.date}-${row.raceClass}`}>{[row.finish, row.raceClass, row.track, row.date && dayLabel(row.date)].filter(Boolean).join(" · ")}</li>
            ))}
          </ul>
        </section>
      ) : null}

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
        {dossier.starts ? <p className="ph-quiet-note">{dossier.starts} finished start{dossier.starts === "1" ? "" : "s"}. A scratch stays in this list and is not a start. A blank trip, condition, jockey, trainer, purse, or claim means that value is not stored for the race.</p> : null}
        {dossier.races.length ? <RaceTable races={dossier.races} /> : <p className="ph-quiet-note">No past races on file yet.</p>}
      </section>

      <div className="ph-grid">
        <section className={`ph-card gx-glass${dossier.sales.length ? "" : " ph-claim-wide"}`}>
          <ClaimValuePanel id={id} summary latestStart={latestStart} />
        </section>
        {dossier.sales.length ? (
          <section className="ph-card gx-glass" aria-labelledby="ph-sales">
            <p className="ph-kicker">Sales</p>
            <h2 id="ph-sales">Auction history</h2>
            <ul className="ph-plain-list">
              {dossier.sales.map((sale, index) => (
                <li key={`${sale.sale}-${sale.hip}-${index}`}>
                  {[sale.sale, sale.date && dayLabel(sale.date), sale.hip && `Hip ${sale.hip}`, sale.status, sale.price, sale.consignor && `Consignor ${sale.consignor}`]
                    .filter(Boolean)
                    .join(" · ")}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {dossier.workouts.length ? (
        <section className="ph-card gx-glass" aria-labelledby="ph-works">
          <p className="ph-kicker">Workouts</p>
          <h2 id="ph-works">Recent works</h2>
          <div className="ph-table-wrap">
            <table className="ph-table">
              <thead>
                <tr><th>Date</th><th>Track</th><th>Distance</th><th>Time</th></tr>
              </thead>
              <tbody>
                {dossier.workouts.map((work, index) => (
                  <tr key={`${work.date}-${work.track}-${index}`}>
                    <td>{work.date ? dayLabel(work.date) : "—"}</td>
                    <td>{work.track ? displayTrackName(work.track) : "—"}</td>
                    <td>{displayDistance(work.distance) || work.distance || "—"}</td>
                    <td>{work.time || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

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
      ) : null}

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
  const showReplay = !upcoming && races.some((race) => race.video);
  const showType = races.some((race) => race.raceClass);
  const showTrip = races.some((race) => tripParts(race).distance || tripParts(race).surface);
  const showCondition = races.some((race) => tripParts(race).condition);
  const showJockey = races.some((race) => race.jockey);
  const showTrainer = races.some((race) => race.trainer);
  const showPurse = races.some((race) => race.purse);
  const showClaim = races.some((race) => race.claimingPrice);
  const showPost = upcoming && races.some((race) => race.postPosition != null);
  const cell = (label: string, value: string) => (
    <td data-label={label} className={value ? undefined : "is-empty"}>{value}</td>
  );
  return (
    <div className="ph-table-wrap">
      <table className="ph-table ph-race-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Track</th>
            <th>Race</th>
            {showPost ? <th>Post</th> : null}
            {showType ? <th>Type</th> : null}
            <th>{upcoming ? "Status" : "Finish"}</th>
            {showTrip ? <th>Trip</th> : null}
            {showCondition ? <th>Condition</th> : null}
            {showJockey ? <th>Jockey</th> : null}
            {showTrainer ? <th>Trainer</th> : null}
            {showPurse ? <th>Purse</th> : null}
            {showClaim ? <th>Claim</th> : null}
            {showReplay ? <th>Replay</th> : null}
          </tr>
        </thead>
        <tbody>
          {races.map((race) => (
            <tr key={race.id}>
              {cell("Date", race.date ? dayLabel(race.date) : "")}
              {cell("Track", race.track ? displayTrackName(race.track) : "")}
              {cell("Race", race.raceNumber != null ? `Race ${race.raceNumber}` : "")}
              {showPost ? cell("Post", race.postPosition != null ? `Post ${race.postPosition}` : "") : null}
              {showType ? cell("Type", race.raceClass || "") : null}
              {cell(upcoming ? "Status" : "Finish", finishLabel(race, upcoming))}
              {showTrip ? cell("Trip", [tripParts(race).distance, tripParts(race).surface].filter(Boolean).join(" ")) : null}
              {showCondition ? cell("Condition", tripParts(race).condition) : null}
              {showJockey ? cell("Jockey", race.jockey || "") : null}
              {showTrainer ? cell("Trainer", race.trainer || "") : null}
              {showPurse ? cell("Purse", race.purse || "") : null}
              {showClaim ? cell("Claim", race.claimingPrice || "") : null}
              {showReplay ? (
                <td data-label="Replay" className={race.video ? undefined : "is-empty"}>
                  {race.video ? (
                    playing === race.id ? (
                      <button type="button" className="ph-quiet" onClick={() => setPlaying(null)}>Close</button>
                    ) : (
                      <button type="button" className="ph-quiet" onClick={() => setPlaying(race.id)}>Replay</button>
                    )
                  ) : null}
                </td>
              ) : null}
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
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : null}
    </div>
  );
}
