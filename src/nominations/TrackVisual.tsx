import { raceCredit, trackCredit, trackInitials } from "./trackMedia";

/** Track or race picture. A missing or hidden photo is a pastel tile with the track initials. */
export function TrackHero({
  slug,
  name,
  state,
  raceName,
  large,
  credits = true,
}: {
  slug: string;
  name: string;
  state: string;
  raceName?: string;
  large?: boolean;
  credits?: boolean;
}) {
  const race = raceName ? raceCredit(raceName) : null;
  const track = trackCredit(slug);
  const photo = race ?? track;
  const logo = track && track.logo && !track.hidden ? track : null;
  return (
    <div className="nom-visual">
      <figure className={`nom-hero${large ? " is-large" : ""}`}>
        {photo ? (
          <img src={photo.photo} alt="" width={800} height={450} loading="lazy" decoding="async" />
        ) : (
          <span className="nom-hero-fallback" aria-hidden="true">
            {trackInitials(name)}
          </span>
        )}
        <span className="nom-hero-shade" aria-hidden="true" />
        <figcaption className="nom-hero-copy">
          {logo ? (
            <img className="nom-logo" src={logo.logo} alt={`${name} logo`} width={48} height={48} />
          ) : photo ? (
            <span className="nom-logo nom-logo-fallback" aria-hidden="true">
              {trackInitials(name)}
            </span>
          ) : null}
          <span>
            <strong>{name}</strong>
            {state ? <small>{state}</small> : null}
          </span>
        </figcaption>
      </figure>
      {credits && (photo || logo?.logoCredit) ? (
        <p className="nom-credit">
          {photo ? (
            <a href={photo.sourceUrl} target="_blank" rel="noreferrer">
              {photo.credit}
            </a>
          ) : null}
          {photo && logo?.logoCredit ? " · " : null}
          {logo?.logoCredit ? (
            <a href={logo.logoSourceUrl} target="_blank" rel="noreferrer">
              {logo.logoCredit}
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

export function photoKind(raceName: string, trackSlug: string): "race" | "track" | "none" {
  if (raceCredit(raceName)) return "race";
  if (trackCredit(trackSlug)) return "track";
  return "none";
}
