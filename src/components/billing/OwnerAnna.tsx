import { useState } from "react";
import { api } from "../../api";
import { speakReply, unlockSpeech } from "../../ai/assistantSpeech";
import { safeReturnTo } from "./PaidFeature";
import "./stable/anna.css";

/** Owner-side Anna. A barn client asks only about their own bills, horses, and nomination payments. */
export default function OwnerAnna() {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [payPath, setPayPath] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function send(text: string) {
    const message = text.trim();
    if (!message) return;
    setError("");
    setDraft("");
    try {
      const turn = await api.post<{ reply: string; payPath: string | null }>("/api/billing/anna/chat", { message });
      setLines((all) => [...all, turn.reply]);
      setPayPath(safeReturnTo(turn.payPath));
      unlockSpeech();
      speakReply(turn.reply);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Anna couldn't answer just now.");
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)}>
        Ask Anna about my bills
      </button>
    );
  }

  return (
    <section className="anna-panel gx-glass owner-anna" aria-label="Anna for horse owners">
      <header className="anna-head">
        <h2>Anna</h2>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Close</button>
      </header>
      <div className="anna-log">
        <p>Ask about your bills, horses, or nomination payments. I only see your own account.</p>
        {lines.map((line, index) => <p key={index} className="anna-bubble">{line}</p>)}
        {payPath && <a className="btn btn-primary" href={payPath}>Pay this bill</a>}
        {error && <p className="bl-error" role="alert">{error}</p>}
      </div>
      <form className="anna-compose" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Ask Anna" placeholder="What do I owe?" />
        <button type="submit" className="btn btn-primary">Send</button>
      </form>
    </section>
  );
}
