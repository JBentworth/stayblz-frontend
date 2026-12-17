import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { pastelFor, trackInitials } from "./trackMedia";
import type { HubPhoto } from "./api";
import type { MeetView } from "./meetDates";

/** Drop a trailing Wikipedia qualifier such as "(race track)" or "(casino)". */
export function displayTrackName(name: string): string {
  const stripped = name.replace(/(?:\s*\([^)]*\))+\s*$/u, "").trim();
  return stripped || name;
}

/**
 * Commons originals are rate-limited. A `/wikipedia/commons/a/ab/File.jpg` URL becomes a 960px thumbnail.
 * 960 is one of the widths Wikimedia will serve (https://w.wiki/GHai).
 * A commons.wikimedia.org Special:FilePath link is left as sent. With ?width=960 the
 * browser follows it to thumb.wikimedia.org, so img-src must allow that host too.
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

/** Wide banner. A file photo fills it. A social post stays off this banner and uses the pastel panel. */
export function TrackBanner({ name, place, state, photo, meet, watch, badges }: { name: string; place: string; state?: string; photo: HubPhoto | null; meet?: MeetView; watch?: ReactNode; badges?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const file = shownPhoto(photo);
  const shown = failed || !file ? null : file;
  const line = shown ? [shown.credit, shown.licence].filter(Boolean).join(" · ") : "";
  return (
    <figure className={`nom-banner${shown ? "" : " is-plain"}`}>
      <div className="nom-photo-slot">
        {shown?.url ? (
          <img src={photoSrc(shown.url)} alt="" width={960} height={540} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <span className="nom-banner-plain" style={{ ["--nom-pastel" as string]: pastelFor(state || name) }} aria-hidden="true">
            <strong>{trackInitials(name)}</strong>
            {state ? <small>{state}</small> : null}
          </span>
        )}
        {shown && line ? <PhotoCredit photo={shown} /> : null}
      </div>
      <figcaption>
        {place ? <small>{place}</small> : null}
        <h1>{name}</h1>
        {badges}
        {meet || watch ? (
          <div className="nom-meet-row">
            {meet ? (
              <p className={meet.kind === "estimated" ? "nom-meet-pill is-estimate" : "nom-meet-pill gx-glass"}>
                <span>{meet.title}</span>
                {meet.note ? <small>{meet.note}</small> : null}
              </p>
            ) : null}
            {watch}
          </div>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** Tiny credit mark. The words stay on the button for screen readers, and open in a popover. */
export function PhotoCredit({ photo }: { photo: HubPhoto }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const fromPointer = useRef(false);
  const parts = [photo.credit, photo.licence].filter((part): part is string => !!part);
  const label = parts.join(", ") || "Photo credit";

  useLayoutEffect(() => {
    if (!open) return;
    const button = root.current?.querySelector("button");
    if (!button) return;
    const placePopover = () => {
      const rect = button.getBoundingClientRect();
      const width = Math.min(260, window.innerWidth - 16);
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const height = 64;
      let top = rect.top - height - 6;
      if (top < 8) top = Math.min(rect.bottom + 6, window.innerHeight - height - 8);
      setPlace({ top, left, width });
    };
    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    return () => {
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className="nom-credit" ref={root}>
      <button
        type="button"
        className="nom-credit-btn"
        aria-label={label}
        aria-expanded={open}
        onPointerDown={() => {
          fromPointer.current = true;
        }}
        onFocus={() => {
          if (fromPointer.current) {
            fromPointer.current = false;
            return;
          }
          setOpen(true);
        }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <span aria-hidden="true">i</span>
      </button>
      {open && place ? (
        <div className="nom-credit-pop" role="dialog" aria-label="Photo credit" style={{ top: place.top, left: place.left, width: place.width }}>
          <p>
            {parts.join(" · ")}
            {photo.creditUrl ? (
              <>
                {" · "}
                <a href={photo.creditUrl} target="_blank" rel="noreferrer">source</a>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Official post, after Contacts. Hidden entirely if the embed never arrives. */
export function TrackSocial({ photo }: { photo: HubPhoto | null }) {
  const social = socialEmbed(photo);
  const [failed, setFailed] = useState(false);
  if (!social || failed) return null;
  const where = social.platform === "instagram" ? "Instagram" : social.platform === "facebook" ? "Facebook" : "X";
  return (
    <section className="nom-social" aria-label={`From the track on ${where}`}>
      <h2>From the track on {where}</h2>
      <SocialEmbed photo={social} onFail={() => setFailed(true)} />
    </section>
  );
}

/** Official post. The platform header stays. No second credit chip. */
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
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!node.querySelector("iframe")) giveUp();
      }, 6000);
    };
    const load = () => {
      arm();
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
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer?.disconnect();
        load();
      }, { rootMargin: "120px 0px" });
      observer.observe(node);
    } else {
      load();
    }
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
