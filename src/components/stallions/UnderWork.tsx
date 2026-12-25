import { useProcessor, useProcessorKnown } from "../billing/processor/processor";
import { stallionsUnderWorkText } from "./underWorkCopy";

/**
 * "Under work": parts of Stayblz Stallions that aren't finished yet say so plainly, right where they'd be used.
 * Remove a line here (or the whole note) as each part goes live.
 */
export function UnderWorkTag() {
  return <span className="st-tag is-warn st-underwork-tag">Under work</span>;
}

/** The directory's short "what's still coming" line. */
export function StallionsUnderWork() {
  const processor = useProcessor();
  const known = useProcessorKnown();
  return (
    <p className="st-underwork" role="note">
      <UnderWorkTag />
      <span>{stallionsUnderWorkText({ known, live: processor.live, provider: processor.provider, label: processor.label })}</span>
    </p>
  );
}
