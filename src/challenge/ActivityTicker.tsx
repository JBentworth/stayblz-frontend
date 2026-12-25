import { money } from "./format";
import type { ChallengeActivityEvent } from "./types";

const KIND_LABEL: Record<ChallengeActivityEvent["kind"], string> = {
  stallion_enrollment: "Stallion enrollment",
  horse_nomination: "Horse nomination",
  stallion_swap: "Stallion swap",
  slot_transfer: "Slot transfer",
};

export default function ActivityTicker({
  events,
  liveEmpty,
}: {
  events: ChallengeActivityEvent[];
  liveEmpty: boolean;
}) {
  if (!events.length) {
    return (
      <section className="sq-ticker" aria-label="Live activity ticker">
        <p className="sq-ticker-kicker">Live Activity</p>
        <p className="sq-ticker-empty">
          {liveEmpty
            ? "Pre-season board. Stallion enrollments, horse nominations, stallion swaps, and slot transfers will appear here as they land."
            : "No recent Challenge activity yet."}
        </p>
      </section>
    );
  }

  return (
    <section className="sq-ticker" aria-label="Live activity ticker">
      <p className="sq-ticker-kicker">Live Activity</p>
      <div className="sq-ticker-track">
        <ul className="sq-ticker-list">
          {events.map((event) => (
            <li key={event.id} className="sq-ticker-item">
              <span className="sq-ticker-kind">{KIND_LABEL[event.kind]}</span>
              <span>{event.message}</span>
              {event.poolDelta > 0 ? <span className="sq-ticker-delta">+{money(event.poolDelta)} Bonus Pool</span> : null}
            </li>
          ))}
          {events.map((event) => (
            <li key={`${event.id}-loop`} className="sq-ticker-item" aria-hidden="true">
              <span className="sq-ticker-kind">{KIND_LABEL[event.kind]}</span>
              <span>{event.message}</span>
              {event.poolDelta > 0 ? <span className="sq-ticker-delta">+{money(event.poolDelta)} Bonus Pool</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
