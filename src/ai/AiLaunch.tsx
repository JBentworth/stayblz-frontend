import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { aiHref, cleanPrefill, type AiResult, type ToolId } from "./contract";

export default function AiLaunch({
  tool,
  label,
  prefill,
  signedIn = true,
  onApply,
}: {
  tool: ToolId;
  label: string;
  prefill?: Record<string, string>;
  signedIn?: boolean;
  onApply?: (result: AiResult) => void;
}) {
  const ai = useAiOptional();
  const destination = aiHref(tool, prefill);
  const mark = <span className="ai-pill" aria-hidden="true">AI</span>;
  if (ai && ai.live !== true) return null;
  if (!ai || !signedIn) {
    return (
      <Link className="ai-launch" to={signedIn ? destination : "/login"} state={signedIn ? undefined : { destination }}>
        {mark}
        {label}
      </Link>
    );
  }
  return (
    <button type="button" className="ai-launch" onClick={() => ai.openTool(tool, cleanPrefill(prefill), onApply)}>
      {mark}
      {label}
    </button>
  );
}
