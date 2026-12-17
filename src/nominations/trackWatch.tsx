import { useEffect, useState } from "react";
import { api } from "../api";
import { liveChannelIds, officialStream, tvHref, type TrackTv } from "./trackTv";

export type { TrackTv } from "./trackTv";

/** Channel ids STAYBLZ TV currently lists as live. Empty when the status call fails. */
export function useLiveChannelIds() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    api
      .get<unknown>("/api/tv/status")
      .then((body) => {
        if (live) setIds(liveChannelIds(body));
      })
      .catch(() => {
        if (live) setIds(new Set());
      });
    return () => {
      live = false;
    };
  }, []);
  return ids;
}

/** Watch on STAYBLZ TV when a channel exists, plus the track's own stream page when it published one. */
export function TrackWatch({ tv, officialStreamUrl, live }: { tv: TrackTv | null; officialStreamUrl: string | null; live: boolean }) {
  const stream = officialStream(officialStreamUrl);
  if (!tv && !stream) return null;
  return (
    <>
      {tv ? (
        <a className="nom-watch gx-glass" href={tvHref(tv.channelId, live)}>
          {live ? <span className="nom-live-dot" aria-hidden="true" /> : null}
          <span>{live ? "Watch on STAYBLZ TV, live now" : "Watch on STAYBLZ TV"}</span>
        </a>
      ) : null}
      {stream ? (
        <a className="nom-watch nom-watch-official gx-glass" href={stream} target="_blank" rel="noreferrer">
          Official live stream
        </a>
      ) : null}
    </>
  );
}
