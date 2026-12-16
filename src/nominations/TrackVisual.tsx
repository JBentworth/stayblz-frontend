import { actionCredit, raceCredit, trackCredit, trackInitials } from "./trackMedia";

export type HeroOverlay = {
  title?: string;
  purse?: string;
  purseLabel?: string;
  grade?: string;
  due?: string;
};

/** Track or race picture. A missing or hidden photo is a pastel tile with the track initials. */
export function TrackHero({
  slug,
  name,
  state,
  raceName,
  seed,
  large,
  credits = true,
  mark = true,
  overlay,
  priority = false,
  /** Track pages show the licensed track photo. Race pages may use an action shot. */
  photo: photoKind = "any",
}: {
  slug: string;
  name: string;
  state: string;
  raceName?: string;
  seed?: string;
  large?: boolean;
  credits?: boolean;
  /** When false, a photo does not grow an initials chip. A real logo still shows. */
  mark?: boolean;
  overlay?: HeroOverlay;
  /** First hero only. Later photos stay lazy. */
  priority?: boolean;
  photo?: "any" | "track";
}) {
  const race = photoKind === "track" || !raceName ? null : raceCredit(raceName);
  const action = photoKind === "track" || race ? null : actionCredit(slug, seed || raceName || name);
  const track = trackCredit(slug);
  const photo = race ?? action ?? track;
  const logo = track && track.logo && !track.hidden ? track : null;
  const title = overlay?.title || name;
  const line = overlay?.title ? [name, state].filter(Boolean).join(" · ") : state;
  return (
    <div className="nom-visual">
      <figure className={`nom-hero${large ? " is-large" : ""}`}>
        {photo ? (
          <img
            src={photo.photo}
            srcSet={`${photo.photo} 800w`}
            sizes={large ? "100vw" : "(max-width: 768px) 100vw, 480px"}
            alt=""
            width={800}
            height={450}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
          />
        ) : (
          <span className="nom-hero-fallback" aria-hidden="true">
            {trackInitials(name || title)}
          </span>
        )}
        <span className="nom-hero-shade" aria-hidden="true" />
        {overlay?.purse || overlay?.grade || overlay?.due ? (
          <div className="nom-hero-dream">
            {overlay.purse ? (
              <p className="nom-purse">
                {overlay.purseLabel ? <span>{overlay.purseLabel}</span> : null}
                {overlay.purse}
              </p>
            ) : null}
            <span className="nom-hero-chips">
              {overlay.grade ? <span className="nom-grade">{overlay.grade}</span> : null}
              {overlay.due ? <span className="nom-due">{overlay.due}</span> : null}
            </span>
          </div>
        ) : null}
        <figcaption className="nom-hero-copy">
          {logo ? (
            <img className="nom-logo" src={logo.logo} alt={`${name} logo`} width={48} height={48} />
          ) : photo && mark ? (
            <span className="nom-logo nom-logo-fallback" aria-hidden="true">
              {trackInitials(name)}
            </span>
          ) : null}
          <span>
            <strong>{title}</strong>
            {line ? <small>{line}</small> : null}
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

export function photoKind(raceName: string, trackSlug: string): "race" | "action" | "track" | "none" {
  if (raceCredit(raceName)) return "race";
  if (actionCredit(trackSlug, raceName)) return "action";
  if (trackCredit(trackSlug)) return "track";
  return "none";
}
