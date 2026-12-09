import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Brand from "../Brand";
import { fmtTime } from "../../appTime";
import AiNotes from "./AiNotes";
import { meetingLink, PADDOCK_NAME } from "./brand";
import type { CallView } from "./engine/call";
import { CopyIcon } from "./icons";

const headings = {
  in: "",
  left: "You've left the Paddock",
  ended: "The call has ended",
  removed: "You were removed from the call",
  failed: "The call was disconnected",
} as const;
const BACK_AFTER = 60;

/** "12 min", "1 h 5 min". */
const length = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
};

/**
 * After a call: what happened (how long you were in, when it ended), rejoin or go back, copy the link for next time,
 * and where AI meeting notes will appear (coming soon). Signed-in people return to the Paddock home by themselves
 * after a minute unless they choose to stay.
 */
export default function LeftScreen({ view, guest, onRejoin, onDone }: { view: CallView; guest: boolean; onRejoin: () => void; onDone: () => void }) {
  const [endedAt] = useState(() => Date.now());
  const [left, setLeft] = useState(guest ? 0 : BACK_AFTER);
  const [copied, setCopied] = useState(false);
  const canRejoin = view.phase !== "removed";
  useEffect(() => {
    if (!left) return;
    const timer = window.setTimeout(() => (left === 1 ? onDone() : setLeft(left - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [left, onDone]);
  const minutes = Math.max(1, Math.round((endedAt - view.joinedAt) / 60_000));
  const copy = () =>
    void navigator.clipboard?.writeText(meetingLink(view.code)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  return (
    <div className="pd-left">
      {left > 0 && (
        <p className="pd-left-timer" role="status">
          <span className="pd-countdown" style={{ ["--p" as string]: left / BACK_AFTER }} aria-hidden="true">
            {left}
          </span>
          Returning to {PADDOCK_NAME}…
          <button type="button" className="pd-link" onClick={() => setLeft(0)}>
            Stay here
          </button>
        </p>
      )}
      <section className={`pd-left-card gx-glass is-${view.phase}`} aria-labelledby="pd-left-title">
        <span className="pd-crest is-large" aria-hidden="true">
          <Brand />
        </span>
        <h1 id="pd-left-title">{headings[view.phase]}</h1>
        <p>{view.phase === "left" ? `You were in “${view.title}” for about ${minutes} minute${minutes === 1 ? "" : "s"}.` : view.endMessage}</p>

        <dl className="pd-left-facts">
          <div>
            <dt>Meeting</dt>
            <dd>{view.title}</dd>
          </div>
          <div>
            <dt>You were in</dt>
            <dd>{length(endedAt - view.joinedAt)}</dd>
          </div>
          <div>
            <dt>{view.phase === "left" ? "Left at" : "Ended at"}</dt>
            <dd>{fmtTime(endedAt, { hour: "numeric", minute: "2-digit", timeZoneName: "short" })}</dd>
          </div>
          <div>
            <dt>Code</dt>
            <dd className="pd-code">{view.code}</dd>
          </div>
        </dl>
        {view.phase === "ended" && <p className="pd-small">The Paddock link still works, so the call can start again later.</p>}

        <div className="pd-actions">
          {canRejoin && (
            <button type="button" className="pd-btn is-quiet" onClick={onRejoin}>
              {view.phase === "ended" ? "Start it again" : "Go back in"}
            </button>
          )}
          <button type="button" className="pd-btn is-primary" onClick={onDone}>
            {guest ? "Done" : `Back to ${PADDOCK_NAME}`}
          </button>
        </div>
        {canRejoin && (
          <button type="button" className="pd-link-btn" onClick={copy}>
            <CopyIcon /> {copied ? "Link copied" : "Copy the Paddock link for next time"}
          </button>
        )}
        <AiNotes variant="row" ended />
        {guest && (
          <p className="pd-small">
            Want to open your own Paddock? <Link to="/signup">Create a free Stayblz account</Link>.
          </p>
        )}
      </section>
    </div>
  );
}
