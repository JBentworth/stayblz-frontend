import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { liveTvHref, type LiveBroadcast } from "../../tv/liveBroadcasts";
import "./live-tv.css";

const TvMark = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.5" y="6" width="19" height="13" rx="2" />
    <path d="M8 2.5l4 3.5 4-3.5" />
  </svg>
);

/** Compact frosted pill that opens Stayblz TV on this live track. */
export default function LiveTvPill({
  broadcast,
  className,
}: {
  broadcast: LiveBroadcast;
  className?: string;
}) {
  const place = (broadcast.track || broadcast.name).trim();
  const stop = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation();
  };
  return (
    <Link
      to={liveTvHref(broadcast)}
      className={`live-tv-pill${className ? ` ${className}` : ""}`}
      aria-label={place ? `Live on Stayblz TV: ${place}` : "Live on Stayblz TV"}
      onClick={stop}
      onPointerDown={stop}
    >
      <TvMark />
      <span className="live-tv-dot" aria-hidden="true" />
      <span className="live-tv-label">Live TV</span>
    </Link>
  );
}

/** Subtle LIVE mark for the Stayblz TV nav item. */
export function LiveTvNavMark({ collapsed }: { collapsed?: boolean }) {
  return (
    <span className={`live-tv-nav${collapsed ? " is-collapsed" : ""}`} aria-hidden="true">
      <span className="live-tv-dot" />
      {collapsed ? null : <span className="live-tv-nav-label">Live</span>}
    </span>
  );
}
