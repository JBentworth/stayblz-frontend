import { useEffect, useState } from "react";
import { ApiError, api } from "../../api";
import { fmtDate } from "../../appTime";
import { useConfirm } from "../ui/Confirm";
import { deviceName, platformPasskeyReady, readPasskeyList, registerPasskey, type SavedPasskey } from "../auth/webauthn";

/**
 * Account → Security: add or remove a device passkey. The browser's own prompt confirms the person.
 * Stayblz does not take a picture or store face data.
 */
export default function PasskeySettings() {
  const confirm = useConfirm();
  const [rows, setRows] = useState<SavedPasskey[]>([]);
  const [state, setState] = useState<"loading" | "off" | "ready" | "error">("loading");
  const [canAdd, setCanAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([api.get<unknown>("/api/auth/passkeys"), platformPasskeyReady()])
      .then(([body, ready]) => {
        if (!live) return;
        setRows(readPasskeyList(body));
        setCanAdd(ready);
        setState("ready");
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && (reason.status === 404 || reason.code === "route_not_found" || reason.code === "passkeys_unconfigured")) {
          setState("off");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Device sign-in couldn't be loaded.");
        setState("error");
      });
    return () => {
      live = false;
    };
  }, []);

  async function add() {
    if (busy || !canAdd) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await registerPasskey(deviceName());
      setRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setNotice("This device can sign you in now.");
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 404 || reason.code === "route_not_found" || reason.code === "passkeys_unconfigured")) {
        setState("off");
        return;
      }
      if (reason instanceof DOMException && reason.name === "InvalidStateError") {
        setError("This device is already saved on your account.");
        return;
      }
      if (reason instanceof DOMException && (reason.name === "NotAllowedError" || reason.name === "AbortError")) {
        setError("Adding this device was cancelled.");
        return;
      }
      setError(reason instanceof Error ? reason.message : "This device couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: SavedPasskey) {
    if (busy) return;
    const sure = await confirm({
      title: `Remove ${row.label}?`,
      message: "This device will need an email and password, or another saved device, the next time it signs in.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!sure) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/api/auth/passkeys/${encodeURIComponent(row.id)}`);
      setRows((current) => current.filter((item) => item.id !== row.id));
      setNotice(`${row.label} was removed.`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 404) {
        setRows((current) => current.filter((item) => item.id !== row.id));
        return;
      }
      setError(reason instanceof Error ? reason.message : "That device couldn't be removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel account-profile acct-section" aria-labelledby="passkey-title">
      <p className="pk-kicker">Passkey</p>
      <h2 id="passkey-title">Device sign-in</h2>
      <p>
        Stayblz asks this phone or computer to confirm it's you with Face ID, a fingerprint, or the device's own
        check. No photo of your face is taken or stored.
      </p>
      {state === "loading" && <p>Loading saved devices…</p>}
      {state === "off" && <p>Device sign-in isn't available on Stayblz yet.</p>}
      {state === "error" && error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {state === "ready" && (
        <>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="pk-note" role="status">
              {notice}
            </p>
          )}
          {rows.length === 0 ? (
            <p>No device is saved yet.</p>
          ) : (
            <ul className="pk-list">
              {rows.map((row) => {
                const added = row.createdAt ? fmtDate(row.createdAt) : "";
                const used = row.lastUsedAt ? fmtDate(row.lastUsedAt) : "";
                return (
                  <li key={row.id} className="pk-row">
                    <p>
                      <strong>{row.label}</strong>
                      <small>
                        {added ? `Added ${added}` : "Saved device"}
                        {used ? ` · Last used ${used}` : ""}
                      </small>
                    </p>
                    <button type="button" onClick={() => void remove(row)} disabled={busy} aria-label={`Remove ${row.label}`}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {canAdd ? (
            <div className="acct-actions pk-actions">
              <button type="button" className="btn btn-quiet" onClick={() => void add()} disabled={busy}>
                {busy ? "Waiting for this device…" : "Add this device"}
              </button>
            </div>
          ) : (
            <p>This browser can't save a passkey. You can still remove a device that was added somewhere else.</p>
          )}
        </>
      )}
    </section>
  );
}
