import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { aiHref, cleanPrefill, type AiResult, type ToolId } from "./contract";
import StayblzAiIcon from "./StayblzAiIcon";

export default function AiLaunch({
  tool,
  label,
  prefill,
  signedIn = true,
  chip = false,
  onApply,
}: {
  tool: ToolId;
  label: string;
  prefill?: Record<string, string>;
  signedIn?: boolean;
  /** Icon-only control. The visible label is the accessible name. */
  chip?: boolean;
  onApply?: (result: AiResult) => void;
}) {
  const ai = useAiOptional();
  const destination = aiHref(tool, prefill);
  const mark = <StayblzAiIcon size={chip ? 34 : 28} />;
  const className = chip ? "ai-launch is-chip" : "ai-launch";
  if (ai && ai.live !== true) return null;
  if (!ai || !signedIn) {
    return (
      <Link className={className} to={signedIn ? destination : "/login"} state={signedIn ? undefined : { destination }} aria-label={chip ? label : undefined}>
        {mark}
        {chip ? null : label}
      </Link>
    );
  }
  return (
    <button type="button" className={className} aria-label={chip ? label : undefined} onClick={() => ai.openTool(tool, cleanPrefill(prefill), onApply)}>
      {mark}
      {chip ? null : label}
    </button>
  );
}
