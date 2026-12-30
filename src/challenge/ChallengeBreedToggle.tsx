import { PROGRAM_BREED_LABELS } from "./breed";
import type { ChallengeBreed } from "./types";

const PROGRAMS: ChallengeBreed[] = ["QH", "TB"];

export default function ChallengeBreedToggle({
  breed,
  onChange,
  locked = false,
  lockNote,
}: {
  breed: ChallengeBreed;
  onChange: (breed: ChallengeBreed) => void;
  locked?: boolean;
  lockNote?: string;
}) {
  return (
    <div className="sq-program-toggle-wrap">
      <div className="sq-breed-toggle sq-program-toggle" role="tablist" aria-label="Challenge program">
        {PROGRAMS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={breed === id}
            disabled={locked && breed !== id}
            className={`sq-tab${breed === id ? " is-on" : ""}`}
            onClick={() => onChange(id)}
          >
            {PROGRAM_BREED_LABELS[id]}
          </button>
        ))}
      </div>
      {locked && lockNote ? <p className="sq-pool-sub sq-program-lock">{lockNote}</p> : null}
    </div>
  );
}
