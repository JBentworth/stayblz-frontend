import { useEffect, useRef, useState } from "react";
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

/** A file photo with no url, or with takedown set, is not shown. A social post is not a file. */
export function shownPhoto(photo: HubPhoto | null): HubPhoto | null {
  if (!photo || photo.takedown || photo.type === "social_embed" || !photo.url) return null;
  return photo;
}

export function socialEmbed(photo: HubPhoto | null): HubPhoto | null {
  if (!photo || photo.takedown || photo.type !== "social_embed" || !photo.postUrl || !photo.handle) return null;
  return photo;
}

/** Wide banner. The name sits on the photo. Credit is a small linked caption. No photo is a short pastel band. */
export function TrackBanner({ name, place, state, photo }: { name: string; place: string; state?: string; photo: HubPhoto | null }) {
  const [failed, setFailed] = useState(false);
  const social = socialEmbed(photo);
  const file = shownPhoto(photo);
  const embed = social && !failed ? social : null;
  const shown = embed ? null : failed || !file ? null : file;
  const creditPhoto = embed ?? (shown ? file : null);
  const line = creditPhoto ? [creditPhoto.credit, creditPhoto.licence].filter(Boolean).join(" · ") : "";
  return (
    <figure className={`nom-banner${embed ? " is-embed" : shown ? "" : " is-plain"}`}>
      {embed ? (
        <SocialEmbed photo={embed} onFail={() => setFailed(true)} />
      ) : shown?.url ? (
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
      {creditPhoto && line ? (
        creditPhoto.creditUrl ? (
          <a className="nom-banner-credit" href={creditPhoto.creditUrl} target="_blank" rel="noreferrer">{line}</a>
        ) : (
          <span className="nom-banner-credit">{line}</span>
        )
      ) : null}
    </figure>
  );
}

/** Official post in the hero. The box stays the banner height if the embed never arrives. */
function SocialEmbed({ photo, onFail }: { photo: HubPhoto; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const failed = useRef(false);
  const failRef = useRef(onFail);
  failRef.current = onFail;
  useEffect(() => {
    const node = host.current;
    if (!node || photo.platform !== "x" || !photo.postUrl) {
      failRef.current();
      return;
    }
    let cancelled = false;
    const giveUp = () => {
      if (cancelled || failed.current) return;
      failed.current = true;
      failRef.current();
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const load = () => {
      const ready = () => {
        const tw = (window as unknown as { twttr?: { widgets?: { load: (el: HTMLElement) => void } } }).twttr;
        tw?.widgets?.load(node);
      };
      if (document.querySelector("script[data-stayblz-x]")) {
        ready();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://platform.twitter.com/widgets.js";
      script.async = true;
      script.dataset.stayblzX = "1";
      script.onload = () => { if (!cancelled) ready(); };
      script.onerror = giveUp;
      document.body.appendChild(script);
    };
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === "function" && !reduced.matches) {
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer?.disconnect();
        load();
      }, { rootMargin: "40% 0px" });
      observer.observe(node);
    } else {
      load();
    }
    const timer = window.setTimeout(() => {
      if (!node.querySelector("iframe")) giveUp();
    }, 6000);
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [photo.handle, photo.platform, photo.postUrl]);
  return (
    <div className="nom-embed" ref={host}>
      <blockquote className="twitter-tweet" data-dnt="true" data-conversation="none">
        <a href={photo.postUrl}>{photo.credit || `Photo: @${photo.handle} on X`}</a>
      </blockquote>
    </div>
  );
}
