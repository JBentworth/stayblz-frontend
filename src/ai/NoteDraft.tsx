import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { aiApi } from "./api";
import { useAiOptional } from "./context";
import { UNCONFIGURED_COPY, hasSuite } from "./contract";
import { AI_METHODS, AI_UNLOCK } from "./homes";
import { draftFailure } from "./noteDraftFailure";
import { clearNoteDraft, readNoteDraft, subscribeNoteDraft, writeNoteDraft } from "./noteDraftMemory";
import UsageMeter from "./UsageMeter";
import { usageNearLimit } from "./usageNearLimit";
import "./ai.css";

/** Turn a working note into invoice lines. The note stays local and is never written to the client memo. */
export default function NoteDraft({
  openByDefault = false,
  memoryKey = "",
  onLines,
  onManual,
}: {
  openByDefault?: boolean;
  memoryKey?: string;
  onLines: (lines: import("./contract").AiLine[]) => void;
  onManual?: () => void;
}) {
  const ai = useAiOptional();
  const saved = readNoteDraft(memoryKey);
  const seenLive = useRef(false);
  const [open, setOpen] = useState(openByDefault || !!saved?.note);
  const [note, setNote] = useState(saved?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(saved?.error ?? "");
  const [payLink, setPayLink] = useState(saved?.payLink ?? false);
  const [manualLink, setManualLink] = useState(saved?.manualLink ?? false);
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
      setManualLink(next.manualLink === true);
      if (next.note) setOpen(true);
    };
    apply();
    return subscribeNoteDraft(apply);
  }, [memoryKey]);

  useEffect(() => {
    if (!memoryKey) return;
    writeNoteDraft(memoryKey, { note, error, payLink, manualLink });
  }, [memoryKey, note, error, payLink, manualLink]);

  async function draft() {
    const text = note.trim();
    if (!text || busy || !entitled) return;
    if (ai?.status?.configured === false) {
      setPayLink(false);
      setManualLink(true);
      setError(UNCONFIGURED_COPY);
      return;
    }
    setBusy(true);
    setError("");
    setPayLink(false);
    setManualLink(false);
    if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: "", payLink: false, manualLink: false });
    try {
      const next = await aiApi.run("note-to-invoice", { note: text, source: "barn-office" });
      ai?.noteUsage(next?.usage ?? null);
      if (!next?.lines.length) {
        const miss = "Stayblz AI returned no invoice lines. Nothing was added.";
        if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: miss, payLink: false, manualLink: true });
        setManualLink(true);
        setError(miss);
      } else {
        onLines(next.lines);
        setNote("");
        setError("");
        setManualLink(false);
        clearNoteDraft(memoryKey);
      }
    } catch (reason) {
      const failed = draftFailure(reason);
      if (memoryKey) writeNoteDraft(memoryKey, { note: text, error: failed.text, payLink: failed.pay, manualLink: failed.manual });
      setPayLink(failed.pay);
      setManualLink(failed.manual);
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
            {manualLink ? (
              <button type="button" className="ai-quiet ai-draft-manual" onClick={() => onManual?.()}>
                Create the invoice manually
              </button>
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
export { DRAFT_AI_UNAVAILABLE, draftFailure } from "./noteDraftFailure";
