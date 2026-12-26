import { useEffect, useState } from "react";
import { afterShellBadgeIdle } from "../shellIdle";
import {
  LIVE_TV_TTL_MS,
  loadLiveBroadcasts,
  matchLiveBroadcast,
  peekLiveBroadcasts,
  subscribeLiveBroadcasts,
  type LiveBroadcast,
} from "./liveBroadcasts";

/** Shared live Stayblz TV list. Pages render immediately; pills appear when the cached status arrives. */
export function useLiveBroadcasts() {
  const [broadcasts, setBroadcasts] = useState<LiveBroadcast[]>(peekLiveBroadcasts);

  useEffect(() => {
    const sync = () => setBroadcasts(peekLiveBroadcasts());
    const stop = subscribeLiveBroadcasts(sync);
    const stopIdle = afterShellBadgeIdle(() => {
      void loadLiveBroadcasts().then(sync);
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadLiveBroadcasts({ force: true }).then(sync);
    }, LIVE_TV_TTL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadLiveBroadcasts().then(sync);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      stopIdle();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return {
    broadcasts,
    anyLive: broadcasts.length > 0,
    forTrack: (track: string | null | undefined) => matchLiveBroadcast(track, broadcasts),
  };
}
