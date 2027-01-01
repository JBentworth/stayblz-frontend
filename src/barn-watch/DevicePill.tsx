import { useEffect, useState } from "react";
import { listWatchDevices } from "./api";
import type { WatchDevice } from "./types";

export default function DevicePill({ barnId }: { barnId: string }) {
  const [devices, setDevices] = useState<WatchDevice[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      void listWatchDevices(barnId, controller.signal)
        .then((rows) => {
          if (!controller.signal.aborted) setDevices(rows);
        })
        .catch(() => {
          if (!controller.signal.aborted) setDevices([]);
        });
    };
    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [barnId]);

  if (!devices?.length) return null;
  const online = devices.some((device) => device.status === "online");
  return (
    <p className={`bw-device ${online ? "is-online" : "is-offline"}`} data-testid="barn-watch-device">
      {online ? "Barn box online" : "Barn box offline"}
    </p>
  );
}
