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
import { AI_METHODS, AI_UNLOCK } from "./homes";
import UsageMeter from "./UsageMeter";
import { usageNearLimit } from "./usageNearLimit";

/** Turn a working note into invoice lines. The note stays local and is never written to the client memo. */
export default function NoteDraft({
  openByDefault = false,
  onLines,
}: {
  openByDefault?: boolean;
  onLines: (lines: AiLine[]) => void;
}) {
  const ai = useAiOptional();
  const [open, setOpen] = useState(openByDefault);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [payLink, setPayLink] = useState(false);
  const entitled = hasSuite(ai?.status ?? null);

  async function draft() {
    const text = note.trim();
    if (!text || busy || !entitled) return;
    if (ai?.status?.configured === false) {
      setPending(UNCONFIGURED_COPY);
      return;
    }
    setBusy(true);
    setError("");
    setPending("");
    setPayLink(false);
    try {
      const next = await aiApi.run("note-to-invoice", { note: text, source: "barn-office" });
      ai?.noteUsage(next?.usage ?? null);
      if (!next?.lines.length) setPending("Stayblz AI returned no invoice lines. Nothing was added.");
      else {
        onLines(next.lines);
        setNote("");
      }
    } catch (reason) {
      if (paymentRequired(reason)) {
        setPayLink(true);
        setError("Add a card or bank account before Stayblz AI can draft this. The invoice stays as you left it.");
      } else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
      else setError(reason instanceof Error ? reason.message : "Stayblz AI could not draft this note.");
    } finally {
      setBusy(false);
    }
  }

  if (ai?.live !== true) return null;

  if (!open) {
    return (
      <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)}>
        Draft from a note
      </button>
    );
  }

  return (
    <section className="ai-card gx-glass" aria-labelledby="note-draft-title">
      <h3 id="note-draft-title">Draft from a note</h3>
      <p className="ai-copy">Write the work in plain words. The lines land on this invoice for you to review. Nothing is sent.</p>
      {ai.status && usageNearLimit(ai.usage, ai.status) ? (
        <UsageMeter status={ai.status} usage={ai.usage} usageState={ai.usageState} compact />
      ) : null}
      {entitled ? (
        <>
          <label className="ai-field">
            <span className="ai-micro">Working note</span>
            <textarea
              value={note}
              maxLength={2000}
              placeholder="Board for two days, farrier, and a shipping charge"
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <button type="button" className="ai-go" disabled={!note.trim() || busy} onClick={() => void draft()}>
            {busy ? "Adding…" : "Add lines"}
          </button>
        </>
      ) : (
        <p className="ai-status">
          Unlock Stayblz AI to draft this. Nothing was generated. <Link to={AI_UNLOCK}>Open billing</Link>
        </p>
      )}
      {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      {error ? (
        <p className="ai-alert" role="alert">
          {error} {payLink ? <Link to={AI_METHODS}>Add a card or bank account</Link> : null}
        </p>
      ) : null}
    </section>
  );
}
