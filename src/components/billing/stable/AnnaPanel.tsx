import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../../../api";
import { paidFeatureBlock, safeReturnTo, usePaidFeature } from "../PaidFeature";
import AnnaAvatar from "./AnnaAvatar";
import AnnaShowcase from "./AnnaShowcase";
import { useStableBilling, type AnnaTurn } from "./stableBillingApi";
import "./anna.css";

type Line = { role: "owner" | "anna"; text: string };

/** Barn Office chat with Anna. Writes wait for a confirm card. */
export default function AnnaPanel() {
  const billing = useStableBilling();
  const navigate = useNavigate();
  const paid = usePaidFeature("barn_assistant");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof billing.annaStatus>> | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [pending, setPending] = useState<AnnaTurn["pendingAction"]>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needPaywall, setNeedPaywall] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const hear = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      setOpen(true);
      if (question) void send(question);
    };
    window.addEventListener("stayblz-ask-anna", hear);
    return () => window.removeEventListener("stayblz-ask-anna", hear);
  });

  function listen() {
    const Speech = (window as unknown as { webkitSpeechRecognition?: new () => { start: () => void; onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null } }).webkitSpeechRecognition
      || (window as unknown as { SpeechRecognition?: new () => { start: () => void; onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null } }).SpeechRecognition;
    if (!Speech) {
      setError("This browser can't hear speech. Type to Anna instead.");
      return;
    }
    const rec = new Speech();
    setListening(true);
    rec.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript ?? "";
      if (said) setDraft(said);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  useEffect(() => {
    if (!open) return;
    setStatusFailed(false);
    billing
      .annaStatus()
      .then((next) => {
        setStatus(next);
        setStatusFailed(false);
      })
      .catch(() => {
        setStatus(null);
        setStatusFailed(true);
      });
  }, [billing, open]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines, pending, open]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError("");
    setLines((all) => [...all, { role: "owner", text: message }]);
    setDraft("");
    try {
      if (!(await paid.ensure())) {
        setNeedPaywall(true);
        return;
      }
      const turn = await billing.annaChat({ message, threadId });
      setThreadId(turn.threadId);
      setLines((all) => [...all, { role: "anna", text: turn.reply }]);
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(turn.reply));
      }
      setPending(turn.pendingAction);
      const nextPath = safeReturnTo(turn.navigateTo);
      if (nextPath) navigate(nextPath);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) {
        setNeedPaywall(true);
        paidFeatureBlock(caught);
      } else {
        setError(caught instanceof Error ? caught.message : "Anna couldn't answer just now.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      await billing.annaConfirm(pending.id);
      setLines((all) => [...all, { role: "anna", text: "Done. I saved that after you confirmed." }]);
      setPending(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That confirm didn't go through.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!pending) return;
    await billing.annaCancel(pending.id).catch(() => undefined);
    setPending(null);
    setLines((all) => [...all, { role: "anna", text: "Cancelled. Nothing was sent." }]);
  }

  if (!open) {
    return (
      <button type="button" className="anna-launch" onClick={() => setOpen(true)}>
        <AnnaAvatar size={32} />
        Ask Anna
      </button>
    );
  }

  return (
    <section className="anna-panel gx-glass" aria-label="Anna, barn assistant">
      <header className="anna-head">
        <AnnaAvatar size={40} />
        <div>
          <h2>Anna</h2>
          <p>Barn billing, owners, and nominations</p>
        </div>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Close
        </button>
      </header>
      <div className="anna-log" ref={logRef}>
        {needPaywall || (paid.feature && !paid.feature.approved) ? (
          <AnnaShowcase
            offer={status?.offer}
            statusFailed={statusFailed}
            onApprove={() => {
              void paid.ensure().then((ok) => {
                if (ok) setNeedPaywall(false);
              });
            }}
          />
        ) : (
          <>
            {lines.length === 0 && (
              <div className="anna-msg">
                <AnnaAvatar size={32} />
                <p className="anna-bubble">{status?.welcome ?? "Hi, I'm Anna. Ask me who owes money, or how Barn Office works."}</p>
              </div>
            )}
            {status?.checklist && status.checklist.done < status.checklist.total && lines.length === 0 && (
              <div className="anna-card">
                <strong>Setup checklist</strong>
                <p>
                  {status.checklist.done} of {status.checklist.total} done
                </p>
                <button type="button" className="btn btn-quiet" onClick={() => void send("Walk me through Barn Office setup")}>
                  Walk me through setup
                </button>
              </div>
            )}
            {lines.map((line, i) => (
              <div key={i} className={`anna-msg${line.role === "owner" ? " is-owner" : ""}`}>
                {line.role === "anna" && <AnnaAvatar size={32} />}
                <p className="anna-bubble">{line.text}</p>
              </div>
            ))}
            {pending && (
              <div className="anna-card" role="group" aria-label="Confirm with Anna">
                <div className="anna-head" style={{ padding: 0, border: 0 }}>
                  <AnnaAvatar size={28} />
                  <strong>{pending.title}</strong>
                </div>
                <p>{pending.summary}</p>
                <div className="anna-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void confirm()} disabled={busy}>
                    {pending.confirmLabel}
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={() => void cancel()} disabled={busy}>
                    Not now
                  </button>
                </div>
              </div>
            )}
            {lines.length === 0 && (
              <div className="anna-prompts">
                {(status?.suggestedPrompts ?? ["Who owes me money?"]).map((prompt) => (
                  <button key={prompt} type="button" className="btn btn-quiet" onClick={() => void send(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            {error && (
              <p className="bl-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
      {!(needPaywall || (paid.feature && !paid.feature.approved)) && (
        <form
          className="anna-compose"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask Anna" aria-label="Ask Anna" maxLength={500} />
          <button type="button" className="btn btn-quiet" onClick={listen} disabled={busy || listening} aria-pressed={listening}>
            {listening ? "Listening…" : "Speak"}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()}>
            Send
          </button>
        </form>
      )}
    </section>
  );
}
