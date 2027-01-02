import { useEffect, useState } from "react";
import { useFeatures } from "../features/flags";
import { barnWatchAvailable } from "./api";
import { readViewerBarn } from "./viewerBarn";

/** Show Barn Watch only when /api/features says barnWatch and GET /cameras returns 200. */
export function useBarnWatchNav(barnId: string | undefined, barnContext: boolean): boolean {
  const flags = useFeatures();
  const [on, setOn] = useState(false);
  const viewerBarnId = !barnContext ? readViewerBarn()?.barnId : "";
  const watchBarnId = barnContext ? barnId : viewerBarnId;
  const canWatch = barnContext || !!viewerBarnId;
  useEffect(() => {
    if (!canWatch || !watchBarnId || !flags.barnWatch) {
      setOn(false);
      return;
    }
    const controller = new AbortController();
    setOn(false);
    void barnWatchAvailable(watchBarnId, controller.signal).then((available) => {
      if (!controller.signal.aborted) setOn(available);
    });
    return () => controller.abort();
  }, [canWatch, watchBarnId, flags.barnWatch]);
  return on;
}
