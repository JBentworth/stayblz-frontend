import { useEffect, useState } from "react";
import { api } from "../api";
import { MISSING_WORKFLOW_COPY, UNCONFIGURED_COPY, isMissingRoute, isUnconfigured, parseResult, paymentRequired, resultText, type AiResult, type AiUsage } from "./contract";

/** A Claim Game card asking an existing Stayblz AI workflow to read that card. */
export type AiExplainRequest = {
  horseName: string;
  /** Empty when the card cannot be sent. Nothing is posted. */
  endpoint: "/api/ai/claim-value" | "";
  body: Record<string, unknown>;
  workflowLabel: string;
  /** Why this draft is limited. Shown with the result. No prices. */
  limit: string;
};

function unsavedClaimValue(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = String((error as { code?: unknown; details?: { code?: unknown } }).code ?? (error as { details?: { code?: unknown } }).details?.code ?? "");
  return code === "claim_value_not_stored" || code === "claim_value_unavailable";
}

const recent = new Map<string, Promise<unknown>>();

/** One post per card open. React's development double-render shares that post. */
function postExplain(key: string, endpoint: string, body: Record<string, unknown>): Promise<unknown> {
  const existing = recent.get(key);
  if (existing) return existing;
  const promise = api.post<unknown>(endpoint, body);
  recent.set(key, promise);
  window.setTimeout(() => {
    if (recent.get(key) === promise) recent.delete(key);
  }, 1500);
  return promise;
}

export default function ExplainPanel({
  request,
  onPayment,
  onUsage,
}: {
  request: AiExplainRequest;
  onPayment: () => void;
  onUsage: (usage: AiUsage | null) => void;
}) {
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(Boolean(request.endpoint));
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);
  const [copied, setCopied] = useState("");
  const key = `${nonce}:${request.endpoint}:${JSON.stringify(request.body)}`;

  useEffect(() => {
    if (!request.endpoint) {
      setBusy(false);
      return;
    }
    let gone = false;
    setBusy(true);
    setError("");
    setPending("");
    setResult(null);
    setCopied("");
    postExplain(key, request.endpoint, request.body)
      .then((payload) => {
        if (gone) return;
        const next = parseResult(payload);
        if (!next) setPending("Stayblz AI returned no draft. Nothing was added to this card.");
        else {
          setResult(next);
          onUsage(next.usage);
        }
      })
      .catch((reason: unknown) => {
        if (gone) return;
        if (paymentRequired(reason)) onPayment();
        else if (unsavedClaimValue(reason)) setPending(reason instanceof Error && reason.message ? reason.message : "That horse has no saved claiming value. Nothing was generated.");
        else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
        else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
        else setError(reason instanceof Error ? reason.message : "Stayblz AI could not read this card.");
      })
      .finally(() => {
        if (!gone) setBusy(false);
      });
    return () => {
      gone = true;
    };
  }, [key, onPayment, onUsage, request.body, request.endpoint]);

  async function copy() {
    if (!result) return;
    const text = `Draft for review.\n\n${resultText(result)}\n\n${request.limit}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied.");
    } catch {
      setCopied("Couldn't copy that draft.");
    }
  }

  if (!request.endpoint) {
    return <p className="ai-status" role="status">{request.limit}</p>;
  }

  return (
    <div className="ai-work">
      <p className="ai-micro">{request.workflowLabel}</p>
      <p className="ai-copy">{request.horseName}</p>
      {busy ? <p className="ai-status" role="status">Reading this card…</p> : null}
      {error ? <p className="ai-alert" role="alert">{error}</p> : null}
      {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      {!busy && (error || pending) ? (
        <button type="button" className="ai-quiet" onClick={() => setNonce((value) => value + 1)}>Try again</button>
      ) : null}
      {result ? (
        <section className="ai-result gx-glass" aria-live="polite">
          <div className="ai-result-top">
            <p className="ai-micro">Claiming value</p>
            <span className="ai-pill">Draft for review</span>
            <span className="ai-pill">Not checked</span>
          </div>
          {result.title ? <h3>{result.title}</h3> : null}
          {result.summary ? <p className="ai-copy ai-keep-lines">{result.summary}</p> : null}
          {result.sections.map((section) => (
            <div key={`${section.label}-${section.body.slice(0, 24)}`}>
              {section.label ? <p className="ai-micro">{section.label}</p> : null}
              {section.body ? <p className="ai-copy ai-keep-lines">{section.body}</p> : null}
            </div>
          ))}
          {result.bullets.length ? (
            <ul className="ai-points">
              {result.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          ) : null}
          {result.warnings.map((warning) => (
            <p key={warning} className="ai-status">{warning}</p>
          ))}
          <p className="ai-status">{request.limit}</p>
          <div className="ai-result-actions">
            <button type="button" className="ai-quiet" onClick={() => void copy()}>Copy</button>
          </div>
          {copied ? <p className="ai-status" role="status">{copied}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
