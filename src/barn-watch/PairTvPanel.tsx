import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { approveErrorMessage } from "./tv/parse";
import { approveTvPairing, listTvPairings, listTvSessions, revokeTvPairing, revokeTvSession } from "./tv/api";
import type { TvOwnerPairing, TvOwnerSession } from "./tv/types";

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
  const [pairings, setPairings] = useState<TvOwnerPairing[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([listTvSessions(barnId, controller.signal), listTvPairings(barnId, controller.signal)])
      .then(([sessionRows, pairingRows]) => {
        if (controller.signal.aborted) return;
        setSessions(sessionRows.filter((row) => !row.revokedAt));
        setPairings(pairingRows);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setSessions([]);
        setPairings([]);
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
      setError(caught instanceof ApiError ? approveErrorMessage(caught) : "That pairing code could not be approved.");
    } finally {
      setBusy(false);
    }
  };

  const revokeSession = async (id: string) => {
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

  const revokePairing = async (id: string) => {
    setBusy(true);
    setError("");
    try {
      await revokeTvPairing(barnId, id);
      setReload((n) => n + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That waiting TV could not be revoked.");
    } finally {
      setBusy(false);
    }
  };

  const loading = sessions === null || pairings === null;
  const empty = !loading && (sessions?.length ?? 0) === 0 && (pairings?.length ?? 0) === 0;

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
        <p className="bw-error" role="alert" data-testid="barn-watch-pair-error">
          {error}
        </p>
      ) : null}
      <h3>Paired TVs</h3>
      {loading ? <p className="bw-muted">Loading paired TVs…</p> : null}
      {empty ? <p className="bw-muted">No TVs are paired to this barn.</p> : null}
      {!loading && !empty ? (
        <ul className="bw-pair-tv-list">
          {(pairings ?? []).map((pairing) => (
            <li key={`pairing-${pairing.id}`}>
              <div>
                <strong>{pairing.name}</strong>
                <p className="bw-muted" data-testid={`barn-watch-waiting-${pairing.id}`}>
                  Waiting for TV · Expires {formatWhen(pairing.expiresAt)}
                </p>
              </div>
              <button
                type="button"
                className="bw-btn-quiet"
                disabled={busy}
                onClick={() => void revokePairing(pairing.id)}
                data-testid={`barn-watch-revoke-pairing-${pairing.id}`}
              >
                Revoke
              </button>
            </li>
          ))}
          {(sessions ?? []).map((session) => (
            <li key={session.id}>
              <div>
                <strong>{session.name}</strong>
                <p className="bw-muted">
                  Last seen {formatWhen(session.lastSeenAt)} · Expires {formatWhen(session.expiresAt)}
                </p>
              </div>
              <button type="button" className="bw-btn-quiet" disabled={busy} onClick={() => void revokeSession(session.id)} data-testid={`barn-watch-revoke-${session.id}`}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
