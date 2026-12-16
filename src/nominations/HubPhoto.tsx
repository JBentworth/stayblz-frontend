import { useState } from "react";
import { pastelFor, trackInitials } from "./trackMedia";
import type { HubPhoto } from "./api";

/** Drop a trailing Wikipedia qualifier such as "(race track)" or "(casino)". */
export function displayTrackName(name: string): string {
  const stripped = name.replace(/(?:\s*\([^)]*\))+\s*$/u, "").trim();
  return stripped || name;
}

/**
 * Commons originals are rate-limited. A `/wikipedia/commons/a/ab/File.jpg` URL becomes a 960px thumbnail.
 * 960 is one of the widths Wikimedia will serve (https://w.wiki/GHai).
 * Other hosts are left as the API sent them.
 */
export function photoSrc(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "upload.wikimedia.org") return url;
    const path = parsed.pathname;
    if (path.includes("/thumb/")) return `${parsed.origin}${path}`;
    const match = path.match(/^\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i);
    if (!match) return url;
    const file = match[3];
    return `${parsed.origin}/wikipedia/commons/thumb/${match[1]}/${match[2]}/${file}/960px-${file}`;
  } catch {
    return url;
  }
}

/** A photo with no url, or with takedown set, is not shown. */
export function shownPhoto(photo: HubPhoto | null): HubPhoto | null {
  if (!photo || photo.takedown || !photo.url) return null;
  return photo;
}

/** Wide banner. The name sits on the photo. Credit is a small linked caption. No photo is a short pastel band. */
export function TrackBanner({ name, place, state, photo }: { name: string; place: string; state?: string; photo: HubPhoto | null }) {
  const [failed, setFailed] = useState(false);
  const payload = shownPhoto(photo);
  const shown = failed ? null : payload;
  const line = payload ? [payload.credit, payload.licence].filter(Boolean).join(" · ") : "";
  return (
    <figure className={`nom-banner${shown ? "" : " is-plain"}`}>
      {shown ? (
        <img src={photoSrc(shown.url)} alt="" width={960} height={540} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <span className="nom-banner-plain" style={{ ["--nom-pastel" as string]: pastelFor(state || name) }} aria-hidden="true">
          <strong>{trackInitials(name)}</strong>
          {state ? <small>{state}</small> : null}
        </span>
      )}
      <figcaption>
        {place ? <small>{place}</small> : null}
        <h1>{name}</h1>
      </figcaption>
      {payload && line ? (
        payload.creditUrl ? (
          <a className="nom-banner-credit" href={payload.creditUrl} target="_blank" rel="noreferrer">{line}</a>
        ) : (
          <span className="nom-banner-credit">{line}</span>
        )
      ) : null}
    </figure>
  );
}
