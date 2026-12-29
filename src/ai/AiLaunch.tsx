import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { aiHref, cleanPrefill, type AiResult, type ToolId } from "./contract";
import StayblzAiIcon from "./StayblzAiIcon";

/** Stallion Match still opens on its deep link. Every other tool now lives on the work page. */
function staysOnToolPage(tool: ToolId): boolean {
  return tool === "stallion-match";
}

export default function AiLaunch({
  tool,
  label,
  prefill,
  signedIn = true,
  chip = false,
  briefing = false,
  row = false,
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
  /** Icon, plus a short AI label from tablet width. The accessible name stays `label`. */
  row?: boolean;
  onApply?: (result: AiResult) => void;
}) {
  const ai = useAiOptional();
  const destination = aiHref(tool, prefill);
  const mark = <StayblzAiIcon size={chip || row ? 22 : briefing ? 22 : 28} />;
  const className = chip ? "ai-launch is-chip" : row ? "ai-launch is-brief is-row" : briefing ? "ai-launch is-brief" : "ai-launch";
  const visible = row ? "AI" : briefing ? "AI Briefing" : label;
  const stop = (event: MouseEvent) => {
    event.stopPropagation();
  };
  if (ai && ai.live !== true) return null;
  if (!staysOnToolPage(tool) || !ai || !signedIn) {
    return (
      <Link
        className={className}
        to={signedIn ? destination : "/login"}
        state={signedIn ? undefined : { destination }}
        aria-label={chip || briefing || row ? label : undefined}
        onClick={stop}
        onPointerDown={stop}
      >
        {mark}
        {chip ? null : row ? <span className="ai-row-label">{visible}</span> : visible}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-label={chip || briefing || row ? label : undefined}
      onPointerDown={stop}
      onClick={(event) => {
        stop(event);
        ai.openTool(tool, cleanPrefill(prefill), onApply);
      }}
    >
      {mark}
      {chip ? null : row ? <span className="ai-row-label">{visible}</span> : visible}
    </button>
  );
}
