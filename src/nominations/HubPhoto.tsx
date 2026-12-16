import { useState } from "react";
import { trackInitials } from "./trackMedia";
import type { HubPhoto } from "./api";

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
          <img src={shown.url} alt="" width={800} height={450} onError={() => setFailed(true)} />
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
