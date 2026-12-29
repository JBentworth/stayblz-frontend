import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, friendly } from "../api";
import { aiApi } from "./api";
import { useAiOptional } from "./context";
import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  hasSuite,
  isMissingRoute,
  paymentRequired,
  type AiLine,
} from "./contract";
import { AI_METHODS, AI_UNLOCK } from "./homes";
import { clearNoteDraft, readNoteDraft, subscribeNoteDraft, writeNoteDraft } from "./noteDraftMemory";
import UsageMeter from "./UsageMeter";
import { usageNearLimit } from "./usageNearLimit";
import "./ai.css";

const DRAFT_FAILED = "Stayblz AI couldn't finish that. Try again.";
const AI_CODES = new Set(["ai_unavailable", "stayblz_ai_unavailable", "ai_not_configured", "model_unconfigured", "model_key_missing"]);

function serverText(reason: ApiError): string {
  const message = typeof reason.details.message === "string" ? reason.details.message.trim() : "";
  const error = typeof reason.details.error === "string" ? reason.details.error.trim() : "";
  return message || error;
}

function draftFailure(reason: unknown): { pay: boolean; text: string } {
  if (paymentRequired(reason)) {
    return { pay: true, text: "Add a card or bank account before Stayblz AI can draft this. The invoice stays as you left it." };
  }
  if (isMissingRoute(reason)) return { pay: false, text: MISSING_WORKFLOW_COPY };
  if (reason instanceof ApiError) {
    const code = String(reason.code ?? reason.details.code ?? "").toLowerCase();
    const text = serverText(reason);
    if (AI_CODES.has(code) && text) return { pay: false, text };
    if (reason.status >= 400 && reason.status < 500 && text) return { pay: false, text };
    if (reason.status === 503 || reason.status === 502 || reason.status === 504) return { pay: false, text: friendly.starting };
    if (reason.status >= 500) return { pay: false, text: friendly.server };
    if (reason.message.trim()) return { pay: false, text: reason.message };
  }
  if (reason instanceof Error && reason.message.trim()) return { pay: false, text: reason.message };
  return { pay: false, text: DRAFT_FAILED };
}

/** Turn a working note into invoice lines. The note stays local and is never written to the client memo. */
export default function NoteDraft({
  openByDefault = false,
  memoryKey = "",
  onLines,
}: {
  openByDefault?: boolean;
  memoryKey?: string;
  onLines: (lines: AiLine[]) => void;
}) {
  const ai = useAiOptional();
  const saved = readNoteDraft(memoryKey);
  const seenLive = useRef(false);
  const [open, setOpen] = useState(openByDefault || !!saved?.note);
  const [note, setNote] = useState(saved?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(saved?.error ?? "");
  const [payLink, setPayLink] = useState(saved?.payLink ?? false);
  const entitled = hasSuite(ai?.status ?? null);
  if (ai?.live === true) seenLive.current = true;

  useEffect(() => {
    if (!memoryKey) return;
    const apply = () => {
      const next = readNoteDraft(memoryKey);
      if (!next) return;
      setNote(next.note);
      setError(next.error);
      setPayLink(next.payLink);
      if (next.note) setOpen(true);
    };
    apply();
    return subscribeNoteDraft(apply);
  }, [memoryKey]);

  useEffect(() => {
    if (!memoryKey) return;
    writeNoteDraft(memoryKey, { note, error, payLink });
  }, [memoryKey, note, error, payLink]);

  async function draft() {
    const text = note.trim();
    if (!text || busy || !entitled) return;
    if (ai?.status?.configured === false) {
      setPayLink(false);
      setError(UNCONFIGURED_COPY);
      return;
    }
    setBusy(true);
    setError("");
    setPayLink(false);
    if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: "", payLink: false });
    try {
      const next = await aiApi.run("note-to-invoice", { note: text, source: "barn-office" });
      ai?.noteUsage(next?.usage ?? null);
      if (!next?.lines.length) {
        const miss = "Stayblz AI returned no invoice lines. Nothing was added.";
        if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: miss, payLink: false });
        setError(miss);
      } else {
        onLines(next.lines);
        setNote("");
        setError("");
        clearNoteDraft(memoryKey);
      }
    } catch (reason) {
      const failed = draftFailure(reason);
      if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: failed.text, payLink: failed.pay });
      setPayLink(failed.pay);
      setError(failed.text);
    } finally {
      setBusy(false);
    }
  }

  if (!seenLive.current && ai?.live !== true) return null;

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
      {ai?.status && usageNearLimit(ai.usage, ai.status) ? (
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
          <div className="ai-draft-go">
            <button type="button" className="ai-go" disabled={!note.trim() || busy} onClick={() => void draft()}>
              {busy ? "Adding…" : "Add lines"}
            </button>
            {error ? (
              <p className="ai-alert" role="alert">
                {error} {payLink ? <Link to={AI_METHODS}>Add a card or bank account</Link> : null}
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <p className="ai-status">
          Unlock Stayblz AI to draft this. Nothing was generated. <Link to={AI_UNLOCK}>Open billing</Link>
        </p>
      )}
    </section>
  );
}

export { clearNoteDraft };
