import { PADDOCK_NAME } from "./brand";

/** A small sparkle for "written for you" (drawn here, nothing to download). */
export function NotesSpark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5 13.8 9l5.7 1.9-5.7 1.9L12 18.4l-1.8-5.6-5.7-1.9L10.2 9Z" />
      <path d="M19 3v3M17.5 4.5h3M5 17v3M3.5 18.5h3" />
    </svg>
  );
}

/**
 * AI meeting notes — NOT built yet (user, 2026-12-09: "an AI report on every meet… if it costs, not for now, show it
 * as coming soon"). It needs speech-to-text for every call plus a summary model, which costs money per minute, so it
 * waits for an owner decision. Until then every place that mentions it says "Coming soon" plainly: no switch, no
 * button that looks like it works, and nothing about a call is recorded or sent anywhere.
 *
 * - `card`: the Paddock home side column.
 * - `row`: one line inside "Before you go in" and after a call.
 */
export default function AiNotes({ variant = "card", ended = false }: { variant?: "card" | "row"; ended?: boolean }) {
  if (variant === "row")
    return (
      <p className="pd-ai-row">
        <span className="pd-ai-icon">
          <NotesSpark size={14} />
        </span>
        <span>
          <strong>AI meeting notes</strong>{" "}
          {ended ? "A written summary of each call will show here." : "A summary after every call."}
        </span>
        <span className="pd-soon">Coming soon</span>
      </p>
    );
  return (
    <section className="pd-section-card pd-ai-card gx-glass" aria-labelledby="pd-ai-title">
      <header>
        <span className="pd-ai-icon is-large">
          <NotesSpark size={20} />
        </span>
        <h2 id="pd-ai-title">AI meeting notes</h2>
        <span className="pd-soon">Coming soon</span>
      </header>
      <p>
        After each {PADDOCK_NAME} call you'll get a short written summary: what was decided, who does what next, and the
        key moments — ready to share with the team.
      </p>
      <ul>
        <li>Only for meetings where the host turns it on.</li>
        <li>Everyone in the call will see when notes are being taken.</li>
      </ul>
      <p className="pd-small">Not switched on yet. Calls are not recorded today.</p>
    </section>
  );
}
