import { useState } from "react";
import { aiApi } from "./api";
import {
  MISSING_WORKFLOW_COPY,
  TOOLS,
  UNCONFIGURED_COPY,
  cleanPrefill,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  resultText,
  toolById,
  type AiResult,
  type AiUsage,
  type ToolId,
} from "./contract";

const FIELDS: Record<ToolId, { key: string; label: string; multiline?: boolean }[]> = {
  "barn-copilot": [{ key: "prompt", label: "Ask", multiline: true }],
  "sale-hip": [
    { key: "hip", label: "Hip" },
    { key: "horse", label: "Horse" },
    { key: "sire", label: "Sire" },
    { key: "dam", label: "Dam" },
    { key: "sale", label: "Sale" },
    { key: "consignor", label: "Consignor" },
    { key: "year", label: "Year" },
    { key: "sex", label: "Sex" },
  ],
  "stallion-match": [
    { key: "stallion", label: "Stallion" },
    { key: "mare", label: "Mare" },
    { key: "breed", label: "Breed" },
  ],
  "race-briefing": [
    { key: "horse", label: "Horse" },
    { key: "race", label: "Race" },
    { key: "track", label: "Track" },
    { key: "date", label: "Date" },
  ],
  "note-to-invoice": [{ key: "note", label: "Note", multiline: true }],
  listing: [
    { key: "horse", label: "Horse" },
    { key: "sire", label: "Sire" },
    { key: "dam", label: "Dam" },
  ],
};

function canRun(tool: ToolId, values: Record<string, string>): boolean {
  const has = (key: string) => Boolean(values[key]?.trim());
  if (tool === "barn-copilot") return has("prompt");
  if (tool === "sale-hip") return has("hip") || has("horse");
  if (tool === "stallion-match") return has("stallion") || has("mare");
  if (tool === "race-briefing") return has("horse") || has("race") || has("track");
  if (tool === "note-to-invoice") return has("note");
  return has("horse");
}

function ResultView({
  tool,
  result,
  onApply,
}: {
  tool: ToolId;
  result: AiResult;
  onApply?: (result: AiResult) => void;
}) {
  const [copied, setCopied] = useState("");
  const [applied, setApplied] = useState("");
  const draft = tool === "note-to-invoice" || tool === "listing";

  async function copy() {
    const text = resultText(result);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied.");
    } catch {
      setCopied("Couldn't copy that draft.");
    }
  }

  return (
    <section className="ai-result gx-glass" aria-live="polite">
      <div className="ai-result-top">
        <p className="ai-micro">{toolById(tool)?.label}</p>
        <span className="ai-pill">Not checked</span>
        {draft ? <span className="ai-pill">Draft</span> : null}
      </div>
      {result.title ? <h3>{result.title}</h3> : null}
      {result.summary ? <p className="ai-copy">{result.summary}</p> : null}
      {result.sections.map((section) => (
        <div key={`${section.label}-${section.body.slice(0, 24)}`}>
          {section.label ? <p className="ai-micro">{section.label}</p> : null}
          {section.body ? <p className="ai-copy">{section.body}</p> : null}
        </div>
      ))}
      {result.bullets.length ? (
        <ul className="ai-points">
          {result.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      ) : null}
      {result.lines.length ? (
        <ul className="ai-lines">
          {result.lines.map((line) => (
            <li key={`${line.description}-${line.price}`}>
              <span>{line.description}</span>
              <span className="ai-num">{[line.quantity && `× ${line.quantity}`, line.price && `$${line.price}`].filter(Boolean).join(" ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {draft ? <p className="ai-status">Draft only. Review it before you save, send, or publish.</p> : null}
      {result.warnings.map((warning) => (
        <p key={warning} className="ai-status">{warning}</p>
      ))}
      <div className="ai-result-actions">
        <button type="button" className="ai-quiet" onClick={() => void copy()}>Copy</button>
        {onApply && tool === "note-to-invoice" && result.lines.length ? (
          <button
            type="button"
            className="ai-quiet"
            onClick={() => {
              onApply(result);
              setApplied("Draft lines were added. Review them before you save or send.");
            }}
          >
            Add draft lines
          </button>
        ) : null}
      </div>
      {copied ? <p className="ai-status" role="status">{copied}</p> : null}
      {applied ? <p className="ai-status" role="status">{applied}</p> : null}
    </section>
  );
}

export default function ToolPanel({
  tool,
  prefill,
  configured,
  showTabs = false,
  onTool,
  onApply,
  onPayment,
  onUsage,
}: {
  tool: ToolId;
  prefill: Record<string, string>;
  configured: boolean | null;
  showTabs?: boolean;
  onTool?: (tool: ToolId) => void;
  onApply?: (result: AiResult) => void;
  onPayment: () => void;
  onUsage: (usage: AiUsage | null) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const field of FIELDS[tool]) next[field.key] = prefill[field.key] ?? "";
    return next;
  });
  const [kind, setKind] = useState(prefill.kind === "syndicate" ? "syndicate" : "listing");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);
  const ready = canRun(tool, values);

  async function run() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    setPending("");
    setResult(null);
    const body: Record<string, unknown> = {};
    for (const field of FIELDS[tool]) {
      const value = values[field.key]?.trim();
      if (value) body[field.key] = value;
    }
    if (prefill.stallionId) body.stallionId = prefill.stallionId;
    if (prefill.horseId) body.horseId = prefill.horseId;
    if (prefill.raceId) body.raceId = prefill.raceId;
    if (prefill.source) body.source = prefill.source;
    if (tool === "listing") body.kind = kind;
    try {
      const next = await aiApi.run(tool, body);
      if (!next) setPending("Stayblz AI returned no draft.");
      else {
        setResult(next);
        onUsage(next.usage);
      }
    } catch (reason) {
      if (paymentRequired(reason)) onPayment();
      else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
      else setError(reason instanceof Error ? reason.message : "Stayblz AI could not run.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-work">
      {showTabs ? (
        <div className="ai-tabs" role="tablist" aria-label="Stayblz AI tools">
          {TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === tool}
              className={item.id === tool ? "is-on" : undefined}
              onClick={() => onTool?.(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <section className="ai-card gx-glass" aria-labelledby={`ai-tool-${tool}`}>
        <p className="ai-micro">Workflow</p>
        <h2 id={`ai-tool-${tool}`}>{toolById(tool)?.label}</h2>
        <p className="ai-copy">{toolById(tool)?.summary}</p>
        {configured === false ? <p className="ai-status">{UNCONFIGURED_COPY}</p> : null}
        {tool === "listing" ? (
          <div className="ai-kind" role="group" aria-label="Draft kind">
            <button type="button" aria-pressed={kind === "listing"} onClick={() => setKind("listing")}>Sale listing</button>
            <button type="button" aria-pressed={kind === "syndicate"} onClick={() => setKind("syndicate")}>Syndicate update</button>
          </div>
        ) : null}
        {FIELDS[tool].map((field) => (
          <label key={field.key} className="ai-field">
            <span className="ai-micro">{field.label}</span>
            {field.multiline ? (
              <textarea value={values[field.key] ?? ""} maxLength={4000} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            ) : (
              <input value={values[field.key] ?? ""} maxLength={200} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            )}
          </label>
        ))}
        <button type="button" className="ai-go" disabled={!ready || busy} onClick={() => void run()}>
          {busy ? "Running…" : "Run Stayblz AI"}
        </button>
        {error ? <p className="ai-alert" role="alert">{error}</p> : null}
        {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      </section>
      {result ? <ResultView tool={tool} result={result} onApply={onApply} /> : null}
    </div>
  );
}

export function prefillFor(tool: ToolId, params: URLSearchParams): Record<string, string> {
  if (params.get("tool") !== tool) return {};
  const bag: Record<string, string> = {};
  for (const field of FIELDS[tool]) {
    const value = params.get(field.key) ?? "";
    if (value) bag[field.key] = value;
  }
  const kind = params.get("kind");
  if (kind === "listing" || kind === "syndicate") bag.kind = kind;
  for (const key of ["stallionId", "horseId", "raceId", "source"]) {
    const value = params.get(key);
    if (value) bag[key] = value;
  }
  return cleanPrefill(bag);
}
