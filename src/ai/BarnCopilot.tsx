import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { billingApi, money } from "../components/billing/billingApi";
import { nominationsApi } from "../nominations/api";
import { raceWatch, type WatchHorse } from "../components/overview/raceWatch";
import { aiApi } from "./api";
import MissingChips from "./MissingChips";
import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  type AiResult,
  type AiUsage,
} from "./contract";
import {
  copilotError,
  deadlinesPrompt,
  followUpPrompt,
  horseBriefPrompt,
  invoicesPrompt,
  runnersPrompt,
  type CopilotBill,
  type CopilotDeadline,
  type CopilotHorse,
} from "./copilotText";

type WorkflowId = "runners" | "invoices" | "deadlines" | "horse";

const WORKFLOWS: { id: WorkflowId; title: string; text: string }[] = [
  { id: "runners", title: "Today's runners", text: "A short brief of horses in your barn that are entered or racing." },
  { id: "invoices", title: "Barn invoices", text: "A billing summary from invoices Stayblz already has." },
  { id: "deadlines", title: "Nomination deadlines", text: "Upcoming nomination payments for horses in your barn." },
  { id: "horse", title: "A horse in your barn", text: "Pick a horse Stayblz already tracks and get a barn note." },
];

function entryLine(horse: WatchHorse): string {
  const next = horse.race?.nextEntry;
  if (!next) return "";
  return [next.track ?? next.slug, next.raceNumber ? `Race ${next.raceNumber}` : "", next.date].filter(Boolean).join(" · ");
}

export default function BarnCopilot({
  configured,
  inDrawer = false,
  onPayment,
  onUsage,
}: {
  configured: boolean | null;
  inDrawer?: boolean;
  onPayment: () => void;
  onUsage: (usage: AiUsage | null) => void;
}) {
  const [horses, setHorses] = useState<CopilotHorse[] | null>(null);
  const [bills, setBills] = useState<CopilotBill[] | null>(null);
  const [deadlines, setDeadlines] = useState<CopilotDeadline[] | null>(null);
  const [loadNote, setLoadNote] = useState("");
  const [workflow, setWorkflow] = useState<WorkflowId | null>(null);
  const [follow, setFollow] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);
  const [context, setContext] = useState("this barn");

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      raceWatch(controller.signal),
      billingApi.overview(controller.signal),
      nominationsApi.mySchedule("month", controller.signal),
    ]).then(([watch, billing, noms]) => {
      if (controller.signal.aborted) return;
      if (watch.status === "fulfilled") {
        setHorses(
          (watch.value.horses ?? []).map((horse) => ({
            id: horse.key,
            name: horse.name,
            next: entryLine(horse),
          })),
        );
      } else setHorses([]);
      if (billing.status === "fulfilled") {
        setBills(
          (billing.value.bills ?? []).slice(0, 8).map((bill) => ({
            number: bill.number || "Invoice",
            status: bill.status,
            total: money(bill.total),
          })),
        );
      } else setBills([]);
      if (noms.status === "fulfilled") {
        setDeadlines(
          noms.value.slice(0, 8).map((row) => ({
            horse: row.horseName || "A horse",
            race: row.raceName || row.label || "Nomination",
            due: row.dueOn || "",
          })),
        );
      } else setDeadlines([]);
      if (watch.status === "rejected" && billing.status === "rejected" && noms.status === "rejected") {
        setLoadNote("Barn records couldn't be loaded. You can still pick a workflow; Stayblz will say what is missing.");
      }
    });
    return () => controller.abort();
  }, []);

  async function run(prompt: string, nextContext: string) {
    if (busy || configured === false) {
      if (configured === false) setPending(UNCONFIGURED_COPY);
      return;
    }
    setBusy(true);
    setError("");
    setPending("");
    setResult(null);
    setContext(nextContext);
    try {
      const next = await aiApi.run("barn-copilot", { prompt });
      if (!next) setPending("Stayblz AI returned no barn note.");
      else {
        setResult(next);
        onUsage(next.usage);
      }
    } catch (reason) {
      if (paymentRequired(reason)) onPayment();
      else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
      else setError(copilotError(reason instanceof Error ? reason.message : "Stayblz AI could not run."));
    } finally {
      setBusy(false);
    }
  }

  function start(id: WorkflowId) {
    setWorkflow(id);
    setFollow("");
    setResult(null);
    setError("");
    setPending("");
    if (id === "horse") return;
    if (id === "runners") {
      const entered = (horses ?? []).filter((horse) => horse.next);
      void run(runnersPrompt(entered.length ? entered : horses ?? []), "today's runners");
      return;
    }
    if (id === "invoices") {
      void run(invoicesPrompt(bills ?? []), "barn invoices");
      return;
    }
    void run(deadlinesPrompt(deadlines ?? []), "nomination deadlines");
  }

  const enteredCount = (horses ?? []).filter((horse) => horse.next).length;

  return (
    <div className="ai-work">
      <section className="ai-card gx-glass" aria-labelledby={inDrawer ? undefined : "ai-tool-barn-copilot"} aria-label={inDrawer ? "Barn Copilot workflows" : undefined}>
        <p className="ai-micro">Workflow</p>
        {inDrawer ? null : <h2 id="ai-tool-barn-copilot">Barn Copilot</h2>}
        <p className="ai-copy">Barn Copilot drafts a note from horses, entries, invoices, and nomination deadlines Stayblz already stores. It does not search the web or invent barn facts.</p>
        {configured === false ? <p className="ai-status">{UNCONFIGURED_COPY}</p> : null}
        {horses === null ? <p className="ai-status" role="status">Loading barn records…</p> : null}
        {loadNote ? <p className="ai-status">{loadNote}</p> : null}
        <div className="ai-guide" role="list">
          {WORKFLOWS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="ai-guide-card"
              aria-pressed={workflow === item.id}
              disabled={busy || horses === null}
              onClick={() => start(item.id)}
            >
              <strong>{item.title}</strong>
              <span>{item.text}</span>
              {item.id === "runners" && horses ? <small>{enteredCount === 1 ? "1 entered" : enteredCount ? `${enteredCount} entered` : "No entries listed"}</small> : null}
              {item.id === "invoices" && bills ? <small>{bills.length === 1 ? "1 invoice" : bills.length ? `${bills.length} invoices` : "No invoices listed"}</small> : null}
              {item.id === "deadlines" && deadlines ? <small>{deadlines.length === 1 ? "1 deadline" : deadlines.length ? `${deadlines.length} deadlines` : "No deadlines listed"}</small> : null}
              {item.id === "horse" && horses ? <small>{horses.length === 1 ? "1 horse" : horses.length ? `${horses.length} horses` : "No horses listed"}</small> : null}
            </button>
          ))}
        </div>
        {workflow === "horse" ? (
          horses?.length ? (
            <div className="ai-horse-pick" role="list" aria-label="Horses in your barn">
              {horses.map((horse) => (
                <button
                  key={horse.id}
                  type="button"
                  className="ai-race"
                  disabled={busy}
                  onClick={() => void run(horseBriefPrompt(horse.name), horse.name)}
                >
                  <span>{horse.name}</span>
                  {horse.next ? <span className="ai-micro">{horse.next}</span> : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="ai-status">No horses are in your barn list yet. Add a horse in My Racing, then come back.</p>
          )
        ) : null}
        {busy ? <p className="ai-status" role="status">Writing the barn note…</p> : null}
        {error ? <p className="ai-alert" role="alert">{error}</p> : null}
        {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      </section>
      {result ? (
        <section className="ai-result gx-glass" aria-live="polite">
          <div className="ai-result-top">
            <p className="ai-micro">Barn note</p>
            <span className="ai-pill">Not checked</span>
          </div>
          {result.title ? <h3>{result.title}</h3> : null}
          {result.summary ? <p className="ai-copy">{result.summary}</p> : null}
          <MissingChips items={result.warnings} />
          {result.sections.map((section) => (
            <div key={`${section.label}-${section.body.slice(0, 24)}`}>
              {section.label ? <p className="ai-micro">{section.label}</p> : null}
              {section.body ? <p className="ai-copy">{section.body}</p> : null}
            </div>
          ))}
          {result.actions.length ? (
            <div className="ai-result-actions">
              {result.actions.map((action) =>
                action.href ? (
                  <Link key={action.label} className="ai-quiet" to={action.href}>{action.label}</Link>
                ) : (
                  <button key={action.label} type="button" className="ai-quiet" disabled={busy} onClick={() => void run(action.prompt, context)}>
                    {action.label}
                  </button>
                ),
              )}
            </div>
          ) : null}
          <label className="ai-field">
            <span className="ai-micro">Follow up on this barn note</span>
            <textarea
              value={follow}
              maxLength={400}
              placeholder="Ask about this note, or name a horse in your barn"
              onChange={(event) => setFollow(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="ai-go"
            disabled={!follow.trim() || busy}
            onClick={() => void run(followUpPrompt(follow, context), context)}
          >
            {busy ? "Running…" : "Follow up"}
          </button>
        </section>
      ) : null}
    </div>
  );
}
