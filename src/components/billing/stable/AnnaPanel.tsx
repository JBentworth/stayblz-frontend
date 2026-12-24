import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../../../api";
import { money } from "../billingApi";
import { askPaidFeature, PaidFeatureRecord, paidFeatureBlock, safeReturnTo, usePaidFeature } from "../PaidFeature";
import AnnaAvatar from "./AnnaAvatar";
import AnnaShowcase from "./AnnaShowcase";
import { useStableBilling, type AnnaTurn } from "./stableBillingApi";
import "./anna.css";

type Line = { role: "owner" | "anna"; text: string };

function pendingAmounts(pending: NonNullable<AnnaTurn["pendingAction"]>) {
  const rows: string[] = [];
  if (typeof pending.amountCents === "number") rows.push(`Amount: ${money(pending.amountCents)}`);
  if (typeof pending.feeCents === "number" && pending.feeCents > 0) rows.push(`Fee: ${money(pending.feeCents)}`);
  const recipients = pending.recipients ?? [];
  if (recipients.length) {
    rows.push(
      `Recipient${recipients.length === 1 ? "" : "s"}: ${recipients
        .map((item) => (typeof item === "string" ? item : `${item.name}${typeof item.amountCents === "number" ? ` ${money(item.amountCents)}` : ""}`))
        .join(", ")}`,
    );
  }
  for (const invoice of pending.invoices ?? []) {
    const bits = [invoice.number, invoice.clientName, typeof invoice.amountCents === "number" ? money(invoice.amountCents) : ""].filter(Boolean);
    if (bits.length) rows.push(bits.join(" · "));
  }
  return rows;
}

/** Barn Office chat with Anna. Read-only questions stay open. Writes wait for a confirm card. */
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
  const [showPricing, setShowPricing] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const hear = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      openChat();
      if (question) void send(question);
    };
    window.addEventListener("stayblz-ask-anna", hear);
    return () => window.removeEventListener("stayblz-ask-anna", hear);
  });

  function openChat() {
    setShowPricing(false);
    setOpen(true);
  }

  function closePanel() {
    setShowPricing(false);
    setOpen(false);
  }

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
    if (showPricing) {
      logRef.current?.scrollTo({ top: 0 });
      return;
    }
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines, pending, open, showPricing]);

  async function openConsentFromBlock(caught: unknown) {
    const blocked = paidFeatureBlock(caught);
    if (!blocked) return false;
    const ok = await askPaidFeature(blocked.feature, blocked.hasPaymentMethod);
    if (ok) await paid.retry();
    return ok;
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError("");
    setLines((all) => [...all, { role: "owner", text: message }]);
    setDraft("");
    try {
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
        const ok = await openConsentFromBlock(caught);
        if (ok) {
          try {
            const turn = await billing.annaChat({ message, threadId });
            setThreadId(turn.threadId);
            setLines((all) => [...all, { role: "anna", text: turn.reply }]);
            setPending(turn.pendingAction);
          } catch (retryCaught) {
            setError(retryCaught instanceof Error ? retryCaught.message : "Anna couldn't answer just now.");
          }
        }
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
      if (paid.loadFailed) {
        setError("Anna's approval couldn't be loaded. Try again.");
        return;
      }
      if (!(await paid.ensure())) return;
      await billing.annaConfirm(pending.id);
      setLines((all) => [...all, { role: "anna", text: "Done. I saved that after you confirmed." }]);
      setPending(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) {
        const ok = await openConsentFromBlock(caught);
        if (ok && pending) {
          try {
            await billing.annaConfirm(pending.id);
            setLines((all) => [...all, { role: "anna", text: "Done. I saved that after you confirmed." }]);
            setPending(null);
            return;
          } catch (retryCaught) {
            setError(retryCaught instanceof Error ? retryCaught.message : "That confirm didn't go through.");
            return;
          }
        }
        return;
      }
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
      <button type="button" className="anna-launch" onClick={openChat}>
        <AnnaAvatar size={32} />
        Ask Anna
      </button>
    );
  }

  const amounts = pending ? pendingAmounts(pending) : [];

  return (
    <section className="anna-panel gx-glass" aria-label="Anna, barn assistant">
      <header className="anna-head">
        <AnnaAvatar size={40} />
        <div>
          <h2>Anna</h2>
          <p>Barn billing, owners, and nominations</p>
        </div>
        <button type="button" className="btn btn-quiet" onClick={closePanel}>
          Close
        </button>
      </header>
      <div className="anna-log" ref={logRef}>
        {showPricing ? (
          <AnnaShowcase
            offer={status?.offer}
            statusFailed={statusFailed}
            onBack={() => setShowPricing(false)}
            onApprove={() => {
              void paid.ensure().then((ok) => {
                if (ok) setShowPricing(false);
              });
            }}
          />
        ) : (
          <>
            {paid.feature?.approved ? <PaidFeatureRecord feature={paid.feature} /> : null}
            {paid.loadFailed ? (
              <p className="bl-error" role="alert">
                Anna's approval couldn't be loaded.{" "}
                <button type="button" className="bl-link" onClick={() => void paid.retry()}>
                  Try again
                </button>
              </p>
            ) : null}
            {paid.feature && !paid.feature.approved ? (
              <p className="anna-price-link">
                <button type="button" className="bl-link" onClick={() => setShowPricing(true)}>
                  See Anna pricing and details
                </button>
              </p>
            ) : null}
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
                {amounts.map((row) => (
                  <p key={row}>{row}</p>
                ))}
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
      {!showPricing && (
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
