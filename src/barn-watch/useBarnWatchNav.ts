import { useEffect, useState } from "react";
import { barnWatchAvailable } from "./api";

/** Show Barn Watch only after GET /cameras returns 200 for the current barn. */
export function useBarnWatchNav(barnId: string | undefined, barnContext: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!barnContext || !barnId) {
      setOn(false);
      return;
    }
    const controller = new AbortController();
    setOn(false);
    void barnWatchAvailable(barnId, controller.signal).then((available) => {
      if (!controller.signal.aborted) setOn(available);
    });
    return () => controller.abort();
  }, [barnContext, barnId]);
  return on;
}
