import { useEffect, useRef, useState } from "react";
import { aiApi } from "./api";
import BarnCopilot from "./BarnCopilot";
import RacePicker from "./RacePicker";
import { raceBriefingBody, raceContext, raceContextLine } from "./raceBrief";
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

const briefPosts = new Map<string, Promise<AiResult | null>>();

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
  inDrawer = false,
}: {
  tool: ToolId;
  prefill: Record<string, string>;
  configured: boolean | null;
  showTabs?: boolean;
  inDrawer?: boolean;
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
  const [picked, setPicked] = useState<Record<string, string> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const seededFields = FIELDS[tool].some((field) => Boolean(prefill[field.key]?.trim()));
  const [editing, setEditing] = useState(!seededFields || tool === "note-to-invoice" || tool === "barn-copilot");
  const autoSale = tool === "sale-hip" && Boolean(prefill.source) && Boolean(prefill.hip?.trim() || prefill.horse?.trim());
  const autoStarted = useRef(false);
  const seeded = tool === "race-briefing" ? raceContext(prefill) : null;
  const context = seeded ?? (picked ? raceContext(picked) : null);
  const briefBody = context && configured !== false ? raceBriefingBody(context) : null;
  const briefKey = briefBody ? `${attempt}:${JSON.stringify(briefBody)}` : "";
  const ready = tool === "race-briefing" ? false : canRun(tool, values);
  const payRef = useRef(onPayment);
  const usageRef = useRef(onUsage);
  payRef.current = onPayment;
  usageRef.current = onUsage;

  useEffect(() => {
    if (!briefKey) return;
    const body = JSON.parse(briefKey.slice(briefKey.indexOf(":") + 1)) as Record<string, unknown>;
    let gone = false;
    setBusy(true);
    setError("");
    setPending("");
    setResult(null);
    const existing = briefPosts.get(briefKey);
    const promise = existing ?? aiApi.run("race-briefing", body);
    if (!existing) {
      briefPosts.set(briefKey, promise);
      window.setTimeout(() => {
        if (briefPosts.get(briefKey) === promise) briefPosts.delete(briefKey);
      }, 1500);
    }
    promise
      .then((next) => {
        if (gone) return;
        if (!next) setPending("Stayblz AI returned no briefing. Nothing was added.");
        else {
          setResult(next);
          usageRef.current(next.usage);
        }
      })
      .catch((reason: unknown) => {
        if (gone) return;
        if (paymentRequired(reason)) payRef.current();
        else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
        else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
        else setError(reason instanceof Error ? reason.message : "Stayblz AI could not run.");
      })
      .finally(() => {
        if (!gone) setBusy(false);
      });
    return () => {
      gone = true;
    };
  }, [briefKey]);

  useEffect(() => {
    if (!autoSale || autoStarted.current || configured === false) return;
    autoStarted.current = true;
    void run();
    // The hip context is already on the request. One run is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSale, configured]);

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

  if (tool === "barn-copilot") {
    return (
      <>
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
        <BarnCopilot configured={configured} inDrawer={inDrawer} onPayment={onPayment} onUsage={onUsage} />
      </>
    );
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
      <section className="ai-card gx-glass" aria-labelledby={inDrawer ? undefined : `ai-tool-${tool}`} aria-label={inDrawer ? toolById(tool)?.label : undefined}>
        {inDrawer ? null : <p className="ai-micro">Workflow</p>}
        {inDrawer ? null : <h2 id={`ai-tool-${tool}`}>{toolById(tool)?.label}</h2>}
        <p className="ai-copy">{toolById(tool)?.summary}</p>
        {configured === false ? <p className="ai-status">{UNCONFIGURED_COPY}</p> : null}
        {tool === "listing" ? (
          <div className="ai-kind" role="group" aria-label="Draft kind">
            <button type="button" aria-pressed={kind === "listing"} onClick={() => setKind("listing")}>Sale listing</button>
            <button type="button" aria-pressed={kind === "syndicate"} onClick={() => setKind("syndicate")}>Syndicate update</button>
          </div>
        ) : null}
        {tool === "race-briefing" && context ? (
          <p className="ai-copy">{raceContextLine(context)}</p>
        ) : null}
        {tool === "race-briefing" && !context ? <RacePicker onPick={setPicked} /> : null}
        {tool !== "race-briefing" && seededFields && !editing ? (
          <div className="ai-context">
            {FIELDS[tool].filter((field) => values[field.key]?.trim()).map((field) => (
              <p key={field.key} className="ai-copy"><span className="ai-micro">{field.label}</span> {values[field.key]}</p>
            ))}
          </div>
        ) : null}
        {tool !== "race-briefing" && seededFields ? (
          <button type="button" className="ai-edit" onClick={() => setEditing((value) => !value)}>
            {editing ? "Hide details" : "Edit details"}
          </button>
        ) : null}
        {tool === "race-briefing" || (seededFields && !editing) ? null : FIELDS[tool].map((field) => (
          <label key={field.key} className="ai-field">
            <span className="ai-micro">{field.label}</span>
            {field.multiline ? (
              <textarea value={values[field.key] ?? ""} maxLength={4000} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            ) : (
              <input value={values[field.key] ?? ""} maxLength={200} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            )}
          </label>
        ))}
        {tool === "race-briefing" && !seeded && picked ? (
          <button type="button" className="ai-quiet" onClick={() => { setPicked(null); setResult(null); setError(""); setPending(""); }}>
            Choose another race
          </button>
        ) : null}
        {tool === "race-briefing" ? (
          busy ? <p className="ai-status" role="status">Writing the race briefing…</p> : context && configured !== false && (error || pending) ? (
            <button type="button" className="ai-quiet" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
          ) : null
        ) : (
          <button type="button" className="ai-go" disabled={!ready || busy} onClick={() => void run()}>
            {busy ? "Running…" : result ? "Run Stayblz AI again" : "Run Stayblz AI"}
          </button>
        )}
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
  for (const key of ["stallionId", "horseId", "raceId", "source", "raceNumber", "mode", "distance", "raceClass", "surface", "runners"]) {
    const value = params.get(key);
    if (value) bag[key] = value;
  }
  return cleanPrefill(bag);
}
