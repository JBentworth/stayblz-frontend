import { useState } from "react";
import { trackInitials } from "./trackMedia";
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

/** Track still from the hub payload. Credit and the licence link render only when the API sent them. */
export function TrackStill({ name, photo, large = false }: { name: string; photo: HubPhoto | null; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const payload = shownPhoto(photo);
  const shown = failed ? null : payload;
  const line = payload ? [payload.credit, payload.licence].filter(Boolean).join(" · ") : "";
  return (
    <div className="nom-visual">
      <figure className={`nom-hero${large ? " is-large" : ""}`}>
        {shown ? (
          <img src={photoSrc(shown.url)} alt="" width={800} height={450} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <span className="nom-hero-fallback" aria-hidden="true">{trackInitials(name)}</span>
        )}
      </figure>
      {payload && line ? (
        <p className="nom-credit">
          {payload.creditUrl ? (
            <a href={payload.creditUrl} target="_blank" rel="noreferrer">{line}</a>
          ) : (
            line
          )}
        </p>
      ) : null}
    </div>
  );
}
