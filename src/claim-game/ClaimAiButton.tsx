import StayblzAiIcon from "../ai/StayblzAiIcon";
import { useAiOptional } from "../ai/context";
import { claimExplain } from "./claimAi";
import type { ClaimEntry } from "./parse";

/** Icon-only Stayblz AI control on a claiming card. Hidden until Stayblz AI is on. */
export default function ClaimAiButton({ entry }: { entry: ClaimEntry }) {
  const ai = useAiOptional();
  if (!ai || ai.live !== true || !entry.horseName.trim()) return null;
  const label = `Explain claiming value for ${entry.horseName.trim()}`;
  return (
    <button type="button" className="cg-ai" aria-label={label} onClick={() => ai.openExplain(claimExplain(entry))}>
      <StayblzAiIcon size={28} />
      <span>Draft for review</span>
    </button>
  );
}
