import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { ackWatchEvent, listWatchEvents } from "./api";
import type { WatchEvent } from "./types";

export default function ActiveAlertBanner({
  barnId,
  onEvents,
}: {
  barnId: string;
  onEvents?: (events: WatchEvent[]) => void;
}) {
  const { user } = useAuth();
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      void listWatchEvents(barnId, controller.signal, true)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setEvents(rows);
          onEvents?.(rows);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [barnId, onEvents]);

  const active = events.filter((row) => !row.acknowledged);
  const acked = events.filter((row) => row.acknowledged);
  if (!active.length && !acked.length) return null;

  const ack = async (event: WatchEvent) => {
    setBusy(event.id);
    setError("");
    try {
      const next = await ackWatchEvent(barnId, event.id);
      const who = user?.displayName || "You";
      setEvents((rows) =>
        rows.map((row) =>
          row.id === event.id
            ? { ...row, acknowledged: next?.acknowledged !== false, acknowledgedBy: who }
            : row,
        ),
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The alarm could not be acknowledged.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="bw-alerts-stack">
      {active.map((event) => (
        <section key={event.id} className="bw-alarm" role="alert" aria-labelledby={`bw-alarm-${event.id}`}>
          <p className="bw-alarm-kicker">Foaling alarm</p>
          <h2 id={`bw-alarm-${event.id}`}>{event.message}</h2>
          {event.cameraName ? <p>{event.cameraName}</p> : null}
          {error ? <p>{error}</p> : null}
          <button type="button" className="bw-alarm-ack" disabled={busy === event.id} onClick={() => void ack(event)}>
            {busy === event.id ? "Saving…" : "I've got it"}
          </button>
        </section>
      ))}
      {acked.map((event) => (
        <section key={event.id} className="bw-alarm is-acked" role="status">
          <p className="bw-alarm-kicker">Acknowledged</p>
          <h2>{event.message}</h2>
          <p>{event.acknowledgedBy ? `${event.acknowledgedBy} has it.` : "Someone on the barn team has it."}</p>
        </section>
      ))}
    </div>
  );
}
