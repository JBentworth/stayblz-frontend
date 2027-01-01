import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { ApiError } from "../api";
import { errorMessage, handoffs, schemaPending, when, type OwnerHandoff } from "./api";
import "./handoff.css";

/** The handoff API is not there yet: migration not applied, or the backend is not deployed. */
const unavailable = (err: unknown) => schemaPending(err) || (err instanceof ApiError && err.status === 404);

const SendHorseSheet = lazy(() => import("./SendHorseSheet"));
const STATUSES = ["racing", "training", "resting", "injured", "retired", "for_sale", "breeding"];


/** Stacked horse photo; a photo that fails to load (or is still blank) falls back to the placeholder circle. */
function HandoffThumb({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <span className="ho-thumb" />;
  return (
    <img
      src={src}
      alt=""
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

/** Owner's live handoff status: Sent -> Pending acceptance -> In training / At breeding farm -> Returned. */
export default function OwnerHandoffs({ horseId }: { horseId?: string | null }) {
  const [rows, setRows] = useState<OwnerHandoff[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [strategyFor, setStrategyFor] = useState<string | null>(null);
  const [strategy, setStrategy] = useState("");
  const [horseStatus, setHorseStatus] = useState("");
  const [showCanceled, setShowCanceled] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await handoffs.list();
      setRows(horseId ? r.handoffs.filter((h) => h.horses.some((x) => x.id === horseId)) : r.handoffs);
      setHidden(false);
    } catch (err) {
      if (unavailable(err)) setHidden(true);
      else setError(errorMessage(err, "Handoffs couldn't be loaded."));
      setRows([]);
    }
  }, [horseId]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  async function act(id: string, kind: "resend" | "cancel") {
    setBusy(id + kind);
    setError("");
    try {
      if (kind === "resend") await handoffs.resend(id);
      else await handoffs.cancel(id);
      await load();
    } catch (err) {
      setError(errorMessage(err, "That didn't work. Try again."));
    } finally {
      setBusy("");
    }
  }

  async function saveStrategy(id: string, hid: string) {
    setBusy(hid);
    try {
      await handoffs.strategy(id, hid, { strategy: strategy.trim() || undefined, status: horseStatus || undefined });
      setStrategyFor(null);
      await load();
    } catch (err) {
      setError(errorMessage(err, "The strategy couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  if (hidden) return null;
  const canceled = (rows ?? []).filter((h) => h.display.key === "canceled");
  const visible = (rows ?? []).filter((h) => h.display.key !== "canceled" || (!horseId && showCanceled));

  return (
    <section className="ho-owner gx-glass" id="handoffs" aria-labelledby="ho-owner-title">
      <header className="ho-owner-head">
        <h2 id="ho-owner-title">Horse handoffs</h2>
        <button type="button" className="ho-btn ho-primary" onClick={() => setSending(true)}>Send horse</button>
      </header>
      {error ? <p className="ho-error" role="alert">{error}</p> : null}
      {rows === null ? (
        <p className="ho-muted">Loading…</p>
      ) : !visible.length ? (
        <p className="ho-muted">Send a horse to a trainer or breeding farm by text or email. You'll see its status here until it comes back.</p>
      ) : (
        <ul className="ho-list">
          {visible.map((h) => {
            const pending = h.status === "sent";
            return (
              <li key={h.id} className="ho-item" data-status={h.display.key}>
                <div className="ho-item-top">
                  <div className="ho-thumbs" aria-hidden="true">
                    {h.horses.slice(0, 3).map((x) => <HandoffThumb key={x.id} src={x.photoUrl} />)}
                  </div>
                  <div className="ho-item-main">
                    <strong>{h.horses.map((x) => x.name).join(", ")}</strong>
                    <small>To {h.recipientName} · {h.recipientRoleLabel}</small>
                  </div>
                  <span className={`ho-badge is-${h.display.key}`}>{h.display.label}</span>
                </div>
                <ol className="ho-steps" aria-label="Handoff progress">
                  {["sent", "pending", "accepted", "returned"].map((k) => {
                    const order = ["sent", "pending", "accepted", "returned"];
                    const at = order.indexOf(h.display.key);
                    const idx = order.indexOf(k);
                    const label = k === "accepted" ? (h.recipientRole === "breeding_farm" ? "At breeding farm" : "Accepted") : k === "pending" ? "Pending" : k === "sent" ? "Link sent" : "Returned";
                    return <li key={k} className={at >= idx && at >= 0 ? "is-done" : ""}>{label}</li>;
                  })}
                </ol>
                <p className="ho-meta">
                  Sent {when(h.sentAt)}
                  {h.openedAt ? ` · Opened ${when(h.openedAt)}` : ""}
                  {h.acceptedAt ? ` · Accepted ${when(h.acceptedAt)}` : ""}
                  {h.reminderCount ? ` · ${h.reminderCount} follow-up${h.reminderCount === 1 ? "" : "s"}${h.lastRemindedAt ? `, last ${when(h.lastRemindedAt)}` : ""}` : h.lastRemindedAt ? ` · Last resent ${when(h.lastRemindedAt)}` : ""}
                </p>
                {pending ? (
                  <div className="ho-actions">
                    <button type="button" className="ho-btn" disabled={!!busy} onClick={() => void act(h.id, "resend")}>{busy === h.id + "resend" ? "Sending…" : "Resend"}</button>
                    <button type="button" className="ho-btn" onClick={() => navigator.clipboard?.writeText(h.shareUrl).catch(() => undefined)}>Copy link</button>
                    <button type="button" className="ho-btn ho-danger" disabled={!!busy} onClick={() => void act(h.id, "cancel")}>Cancel</button>
                  </div>
                ) : null}
                {h.horses.some((x) => x.returnedAt) ? (
                  <ul className="ho-returned">
                    {h.horses.filter((x) => x.returnedAt).map((x) => (
                      <li key={x.id}>
                        <span><strong>{x.name}</strong> returned {when(x.returnedAt)}{x.returnStrategy ? ` · Strategy: ${x.returnStrategy}` : ""}</span>
                        {strategyFor === x.id ? (
                          <div className="ho-strategy">
                            <input value={strategy} onChange={(e) => setStrategy(e.target.value)} placeholder="New strategy, e.g. rest 30 days" maxLength={500} aria-label={`Strategy for ${x.name}`} />
                            <select value={horseStatus} onChange={(e) => setHorseStatus(e.target.value)} aria-label={`Status for ${x.name}`}>
                              <option value="">Keep status</option>
                              {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                            </select>
                            <button type="button" className="ho-btn ho-primary" disabled={busy === x.id} onClick={() => void saveStrategy(h.id, x.id)}>Save</button>
                          </div>
                        ) : (
                          <button type="button" className="ho-btn" onClick={() => { setStrategyFor(x.id); setStrategy(x.returnStrategy ?? ""); setHorseStatus(""); }}>
                            Update strategy
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {!horseId && canceled.length > 0 ? (
        <button type="button" className="ho-btn ho-canceled-toggle" onClick={() => setShowCanceled((open) => !open)}>
          {showCanceled ? "Hide canceled" : `Show canceled (${canceled.length})`}
        </button>
      ) : null}
      {sending ? (
        <Suspense fallback={null}>
          <SendHorseSheet horseId={horseId} onClose={() => setSending(false)} onSent={() => void load()} />
        </Suspense>
      ) : null}
    </section>
  );
}
