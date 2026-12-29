import { useState } from "react";
import { Link } from "react-router-dom";
import { aiApi } from "./api";
import { useAiOptional } from "./context";
import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  hasSuite,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  type AiLine,
} from "./contract";
import { AI_UNLOCK } from "./homes";
import StayblzAiIcon from "./StayblzAiIcon";
import UsageMeter from "./UsageMeter";
import { usageNearLimit } from "./usageNearLimit";

/** Turn a barn note into invoice lines on the open draft. Nothing is saved or sent from here. */
export default function NoteDraft({
  note,
  onNote,
  onLines,
}: {
  note: string;
  onNote: (value: string) => void;
  onLines: (lines: AiLine[], note: string) => void;
}) {
  const ai = useAiOptional();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const entitled = hasSuite(ai?.status ?? null);

  async function draft() {
    const text = note.trim();
    if (!text || busy) return;
    if (!entitled) {
      setError("");
      setPending("");
      return;
    }
    if (ai?.status?.configured === false) {
      setPending(UNCONFIGURED_COPY);
      return;
    }
    setBusy(true);
    setError("");
    setPending("");
    try {
      const next = await aiApi.run("note-to-invoice", { note: text, source: "barn-office" });
      if (!next?.lines.length) setPending("Stayblz AI returned no invoice lines. Nothing was added.");
      else {
        onLines(next.lines, text);
        ai?.noteUsage(next.usage);
      }
    } catch (reason) {
      if (paymentRequired(reason)) ai?.goToBilling();
      else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
      else setError(reason instanceof Error ? reason.message : "Stayblz AI could not draft this note.");
    } finally {
      setBusy(false);
    }
  }

  if (ai?.live !== true) return null;

  return (
    <section className="ai-card gx-glass" aria-labelledby="note-draft-title">
      <p className="ai-micro">Barn Office</p>
      <h3 id="note-draft-title">Draft from a note</h3>
      <p className="ai-copy">Write the work in plain words. The lines land on this invoice for you to review. Nothing is sent.</p>
      {ai.status && usageNearLimit(ai.usage, ai.status) ? (
        <UsageMeter status={ai.status} usage={ai.usage} usageState={ai.usageState} compact />
      ) : null}
      <label className="ai-field">
        <span className="ai-micro">Note</span>
        <textarea
          value={note}
          maxLength={2000}
          placeholder="Board for two days, farrier, and a shipping charge"
          onChange={(event) => onNote(event.target.value)}
        />
      </label>
      {entitled ? (
        <button type="button" className="ai-go" disabled={!note.trim() || busy} onClick={() => void draft()}>
          <StayblzAiIcon size={22} />
          {busy ? "Drafting…" : "Draft from a note"}
        </button>
      ) : (
        <p className="ai-status">
          Unlock Stayblz AI to draft this. Nothing was generated. <Link to={AI_UNLOCK}>Open billing</Link>
        </p>
      )}
      {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      {error ? <p className="ai-alert" role="alert">{error}</p> : null}
    </section>
  );
}
