import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { aiHref, cleanPrefill, hasSuite, type AiResult, type ToolId } from "./contract";
import { prefetchRaceBriefing } from "./ToolPanel";
import StayblzAiIcon from "./StayblzAiIcon";

export default function AiLaunch({
  tool,
  label,
  prefill,
  signedIn = true,
  chip = false,
  briefing = false,
  onApply,
}: {
  tool: ToolId;
  label: string;
  prefill?: Record<string, string>;
  signedIn?: boolean;
  /** Icon-only control. The visible label is the accessible name. */
  chip?: boolean;
  /** Compact labeled pill for a race row. */
  briefing?: boolean;
  onApply?: (result: AiResult) => void;
}) {
  const ai = useAiOptional();
  const destination = aiHref(tool, prefill);
  const mark = <StayblzAiIcon size={chip ? 34 : briefing ? 22 : 28} />;
  const className = chip ? "ai-launch is-chip" : briefing ? "ai-launch is-brief" : "ai-launch";
  const visible = briefing ? "AI Briefing" : label;
  const stop = (event: MouseEvent) => {
    event.stopPropagation();
  };
  if (ai && ai.live !== true) return null;
  if (!ai || !signedIn) {
    return (
      <Link
        className={className}
        to={signedIn ? destination : "/login"}
        state={signedIn ? undefined : { destination }}
        aria-label={chip || briefing ? label : undefined}
        onClick={stop}
        onPointerDown={stop}
      >
        {mark}
        {chip ? null : visible}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-label={chip || briefing ? label : undefined}
      onPointerDown={stop}
      onClick={(event) => {
        stop(event);
        const next = cleanPrefill(prefill);
        if (tool === "race-briefing" && hasSuite(ai.status)) prefetchRaceBriefing(next);
        ai.openTool(tool, next, onApply);
      }}
    >
      {mark}
      {chip ? null : visible}
    </button>
  );
}
