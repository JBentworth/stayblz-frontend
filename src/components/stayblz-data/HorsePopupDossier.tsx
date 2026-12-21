import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../../appTime";
import { splitCoverage } from "../../pages/PublicHorseDossier";
import { displayDistance, displaySex } from "../../share/horseDisplay";
import { displayTrackName, finishField, type HorseHistoryRace } from "../../share/horseHistory";
import type { HorseDossier } from "../../share/horseDossier";
import HorseCatalogLink from "../../share/HorseCatalogLink";
import ClaimValuePanel from "../../claim-value/ClaimValuePanel";

function dayLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { month: "short", day: "numeric", year: "numeric" });
  return value;
}

function missing(items: string[]): string {
  if (!items.length) return "";
  if (items.length === 1) return `${items[0]} is not stored.`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]} are not stored.`;
}

function finishLabel(race: HorseHistoryRace): string {
  if (race.status === "scratched") return "Scratched";
  if (race.status === "unplaced" || (race.finish == null && race.status !== "finished")) return "Result not on file";
  return finishField(race) || "";
}

function raceLine(race: HorseHistoryRace, upcoming: boolean): string {
  const trip = [displayDistance(race.distance) || race.distance, race.surface, race.condition].filter(Boolean).join(" ");
  return [
    race.date ? dayLabel(race.date) : "",
    race.track ? displayTrackName(race.track) : "",
    race.raceNumber != null ? `Race ${race.raceNumber}` : "",
    upcoming && race.postPosition != null ? `Post ${race.postPosition}` : "",
    upcoming && race.program ? `Program ${race.program}` : "",
    race.raceClass,
    upcoming ? "Entered" : finishLabel(race),
    trip,
    race.jockey,
    race.trainer,
    race.purse,
    race.claimingPrice ? `Claim ${race.claimingPrice}` : "",
  ].filter(Boolean).join(" · ");
}

export default function HorsePopupDossier({
  id,
  dossier,
  pageHref,
  last30,
}: {
  id: string;
  dossier: HorseDossier;
  pageHref: string;
  last30: string;
}) {
  const [playing, setPlaying] = useState<string | null>(null);
  const identity = [dossier.breed, displaySex(dossier.sex), dossier.age ? `${dossier.age} yrs` : "", dossier.foalYear ? `Foaled ${dossier.foalYear}` : "", dossier.color]
    .filter(Boolean)
    .join(" · ");
  const pedigreeMissing = missing([
    !dossier.sire ? "Sire" : "",
    !dossier.dam ? "Dam" : "",
    !dossier.damSire ? "Dam sire" : "",
    !dossier.sireSire && !dossier.sireDam && !dossier.damDam ? "Earlier generations" : "",
  ].filter(Boolean));
  const peopleMissing = missing([
    !dossier.owner ? "Owner" : "",
    !dossier.breeder ? "Breeder" : "",
    !dossier.trainer ? "Trainer" : "",
    !dossier.jockey ? "Jockey" : "",
  ].filter(Boolean));
  const photo = dossier.photos.find((item) => item.verifiedMatch) ?? null;

  return (
    <div className="hp-body hp-dossier">
      <header className="hp-head">
        <p className="hp-kicker">Horse profile</p>
        <h2>{dossier.name}</h2>
        {identity ? <p className="hp-facts">{identity}</p> : null}
        {last30 ? <p className="hp-facts">{last30}</p> : null}
        <div className="hp-actions">
          <Link className="hp-open" to={pageHref}>Open horse page</Link>
          {dossier.catalog ? <Link className="hp-quiet" to={dossier.catalog.href}>{dossier.catalog.title}</Link> : <HorseCatalogLink name={dossier.name} className="hp-quiet" />}
        </div>
      </header>

      {photo ? (
        <figure className="hp-photo">
          <img src={photo.url} alt={dossier.name} />
          {photo.credit ? <figcaption>{photo.credit}</figcaption> : null}
        </figure>
      ) : (
        <p className="hp-note">No photo matched to this horse is stored.</p>
      )}

      <section className="hp-section" aria-labelledby="hp-career">
        <h3 id="hp-career">Career</h3>
        <dl className="hp-stats">
          <div><dt>Starts</dt><dd>{dossier.starts || "0"}</dd></div>
          <div><dt>Wins</dt><dd>{dossier.wins || "0"}</dd></div>
          <div><dt>2nd</dt><dd>{dossier.places || "0"}</dd></div>
          <div><dt>3rd</dt><dd>{dossier.shows || "0"}</dd></div>
          <div><dt>Earnings</dt><dd>{dossier.earnings || "Not stored"}</dd></div>
        </dl>
        <p className="hp-note">Career counts finished starts only. A scratch is not a start. The last-30-days line is a separate window.</p>
      </section>

      <section className="hp-section" aria-labelledby="hp-pedigree">
        <h3 id="hp-pedigree">Pedigree</h3>
        <dl className="hp-grid">
          {dossier.sire ? <div><dt>Sire</dt><dd>{dossier.sire}</dd></div> : null}
          {dossier.dam ? <div><dt>Dam</dt><dd>{dossier.dam}</dd></div> : null}
          {dossier.damSire ? <div><dt>Dam sire</dt><dd>{dossier.damSire}</dd></div> : null}
          {dossier.sireSire ? <div><dt>Sire's sire</dt><dd>{dossier.sireSire}</dd></div> : null}
          {dossier.sireDam ? <div><dt>Sire's dam</dt><dd>{dossier.sireDam}</dd></div> : null}
          {dossier.damDam ? <div><dt>Dam's dam</dt><dd>{dossier.damDam}</dd></div> : null}
        </dl>
        {pedigreeMissing ? <p className="hp-note">{pedigreeMissing}</p> : null}
      </section>

      <section className="hp-section" aria-labelledby="hp-people">
        <h3 id="hp-people">Connections</h3>
        <dl className="hp-grid">
          {dossier.trainer ? <div><dt>Trainer</dt><dd>{dossier.trainer}</dd></div> : null}
          {dossier.jockey ? <div><dt>Jockey</dt><dd>{dossier.jockey}</dd></div> : null}
          {dossier.owner ? <div><dt>Owner</dt><dd>{dossier.owner}</dd></div> : null}
          {dossier.breeder ? <div><dt>Breeder</dt><dd>{dossier.breeder}</dd></div> : null}
        </dl>
        {peopleMissing ? <p className="hp-note">{peopleMissing}</p> : null}
      </section>

      <section className="hp-section" aria-labelledby="hp-years">
        <h3 id="hp-years">Year by year</h3>
        {dossier.years.length ? (
          <ul className="hp-races">
            {dossier.years.map((row) => (
              <li className="hp-race" key={row.year}>
                <p>{row.year} · {row.starts} starts · {row.wins} wins · {row.places} second · {row.shows} third{row.earnings ? ` · ${row.earnings}` : ""}</p>
              </li>
            ))}
          </ul>
        ) : <p className="hp-note">No yearly record is stored.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-splits">
        <h3 id="hp-splits">Surface, track condition, and distance</h3>
        {dossier.splits.length ? dossier.splits.map((group) => (
          <div key={group.title}>
            <p className="hp-note">{splitCoverage(group, dossier.starts)}</p>
            <ul className="hp-races">
              {group.rows.map((row) => (
                <li className="hp-race" key={row.label}>{group.title} {row.label} · {row.starts} starts · {row.wins}-{row.places}-{row.shows}</li>
              ))}
            </ul>
          </div>
        )) : <p className="hp-note">No surface, track condition, or distance record is stored for the finished starts.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-speed">
        <h3 id="hp-speed">Speed figures</h3>
        <p className="hp-note">{dossier.speedFigure ? `Best stored speed figure ${dossier.speedFigure}.` : "No speed figure is stored for this horse."}</p>
      </section>

      <section className="hp-section" aria-labelledby="hp-upcoming">
        <h3 id="hp-upcoming">Upcoming entries</h3>
        {dossier.upcoming.length ? (
          <ul className="hp-races">
            {dossier.upcoming.map((race) => (
              <li className="hp-race" key={race.id}>
                <p>{raceLine(race, true)}</p>
                {dossier.sex || dossier.age ? <p className="hp-note">{[displaySex(dossier.sex), dossier.age ? `${dossier.age} yrs` : ""].filter(Boolean).join(" · ")}</p> : null}
              </li>
            ))}
          </ul>
        ) : <p className="hp-note">No upcoming entry is stored.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-history">
        <h3 id="hp-history">Race history</h3>
        {dossier.races.length ? (
          <ol className="hp-races">
            {dossier.races.map((race) => (
              <li className="hp-race" key={race.id}>
                <p>{raceLine(race, false)}</p>
                {race.video ? (
                  playing === race.id ? (
                    <div className="hp-player">
                      <iframe src={race.video.embedUrl} title={race.video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
                      <button type="button" className="hp-quiet" onClick={() => setPlaying(null)}>Close video</button>
                    </div>
                  ) : (
                    <button type="button" className="hp-quiet" onClick={() => setPlaying(race.id)}>Replay</button>
                  )
                ) : null}
              </li>
            ))}
          </ol>
        ) : <p className="hp-note">No past races are stored.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-works">
        <h3 id="hp-works">Workouts</h3>
        {dossier.workouts.length ? (
          <ul className="hp-races">
            {dossier.workouts.map((work, index) => (
              <li className="hp-race" key={`${work.date}-${work.track}-${index}`}>{[work.date, work.track, work.distance, work.time, work.note].filter(Boolean).join(" · ")}</li>
            ))}
          </ul>
        ) : <p className="hp-note">No workouts are stored.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-sales">
        <h3 id="hp-sales">Sales</h3>
        {dossier.sales.length ? (
          <ul className="hp-races">
            {dossier.sales.map((sale, index) => (
              <li className="hp-race" key={`${sale.sale}-${sale.hip}-${index}`}>{[sale.sale, sale.date, sale.hip && `Hip ${sale.hip}`, sale.price, sale.consignor].filter(Boolean).join(" · ")}</li>
            ))}
          </ul>
        ) : <p className="hp-note">No auction sale is stored.</p>}
      </section>

      <section className="hp-section" aria-labelledby="hp-claim">
        <h3 id="hp-claim">Claiming value</h3>
        <ClaimValuePanel id={id} summary latestStart={dossier.races.find((race) => race.finish != null)?.date || ""} />
      </section>
    </div>
  );
}
