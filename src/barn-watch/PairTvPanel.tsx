import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { approveTvPairing, listTvSessions, revokeTvSession } from "./tv/api";
import type { TvOwnerSession } from "./tv/types";

function formatWhen(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function PairTvPanel({ barnId, onClose }: { barnId: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("House TV");
  const [sessions, setSessions] = useState<TvOwnerSession[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void listTvSessions(barnId, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setSessions(rows.filter((row) => !row.revokedAt));
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setSessions([]);
        setError(caught instanceof Error ? caught.message : "Paired TVs could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, reload]);

  const approve = async () => {
    setBusy(true);
    setError("");
    try {
      await approveTvPairing(barnId, code, name);
      setCode("");
      setReload((n) => n + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That pairing code could not be approved.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    setBusy(true);
    setError("");
    try {
      await revokeTvSession(barnId, id);
      setReload((n) => n + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That TV could not be revoked.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="gx-glass bw-pair-tv" data-testid="barn-watch-pair-tv" aria-labelledby="bw-pair-tv-title">
      <div className="bw-pair-tv-head">
        <h2 id="bw-pair-tv-title">Pair a TV</h2>
        <button type="button" className="bw-btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="bw-muted">Open stayblz-app.com/tv/barn-watch on the TV, then enter the code shown there.</p>
      <label className="bw-pair-tv-field">
        Code
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          maxLength={8}
          data-testid="barn-watch-pair-code"
          aria-label="TV pairing code"
        />
      </label>
      <label className="bw-pair-tv-field">
        Screen name
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} data-testid="barn-watch-pair-name" />
      </label>
      <button type="button" className="bw-btn" disabled={busy || code.replace(/[^A-Z0-9]/gi, "").length < 6} onClick={() => void approve()} data-testid="barn-watch-pair-approve">
        Approve TV
      </button>
      {error ? (
        <p className="bw-error" role="alert">
          {error}
        </p>
      ) : null}
      <h3>Paired TVs</h3>
      {sessions === null ? <p className="bw-muted">Loading paired TVs…</p> : null}
      {sessions && sessions.length === 0 ? <p className="bw-muted">No TVs are paired to this barn.</p> : null}
      {sessions && sessions.length > 0 ? (
        <ul className="bw-pair-tv-list">
          {sessions.map((session) => (
            <li key={session.id}>
              <div>
                <strong>{session.name}</strong>
                <p className="bw-muted">
                  Last seen {formatWhen(session.lastSeenAt)} · Expires {formatWhen(session.expiresAt)}
                </p>
              </div>
              <button type="button" className="bw-btn-quiet" disabled={busy} onClick={() => void revoke(session.id)} data-testid={`barn-watch-revoke-${session.id}`}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
