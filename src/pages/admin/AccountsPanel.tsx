import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../../api";
import { useAuth } from "../../auth";
import { canUse, roleLabel } from "../../components/account/roles";
import Modal from "../../components/Modal";
import { fmtDate } from "../../appTime";
import { accountMatchesQuery, canModerateAccount, type AccountRow } from "./accountModeration";

export type { AccountRow };

type Load = { data: AccountRow[] | null; loading: boolean; error: string };
type PendingAction = { account: AccountRow; kind: "suspend" | "restore" | "delete" };

const SEARCH_WAIT_MS = 300;

function accountsPath(query: string) {
  const q = query.trim();
  return q ? `/api/admin/accounts?q=${encodeURIComponent(q)}` : "/api/admin/accounts";
}

function displayName(account: AccountRow) {
  return (account.name ?? "").trim() || "No name yet";
}

export default function AccountsPanel({
  onAccountsChange,
  onChanged,
}: {
  onAccountsChange?: (accounts: AccountRow[]) => void;
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const staff = canUse(user, "admin");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<Load>({ data: null, loading: staff, error: "" });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(draft.trim()), SEARCH_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [draft]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!staff) return;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    api
      .get<Record<string, unknown>>(accountsPath(query), { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const rows = Array.isArray(body.accounts) ? (body.accounts as AccountRow[]) : [];
        setState({ data: rows, loading: false, error: "" });
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: reason instanceof Error ? reason.message : "This list could not be loaded.",
        }));
      });
    return () => controller.abort();
  }, [staff, query, attempt]);

  const visible = useMemo(
    () => (state.data ?? []).filter((account) => accountMatchesQuery(account, query)),
    [state.data, query],
  );

  useEffect(() => {
    if (state.data && !query) onAccountsChange?.(state.data);
  }, [state.data, query, onAccountsChange]);

  function openDialog(account: AccountRow, kind: PendingAction["kind"]) {
    setDialog({ account, kind });
    setReason("");
    setDialogError("");
    setActionError("");
  }

  function closeDialog() {
    if (pending) return;
    setDialog(null);
    setReason("");
    setDialogError("");
  }

  async function confirmDialog() {
    if (!dialog || pending) return;
    const { account, kind } = dialog;
    const trimmed = reason.trim().slice(0, 300);
    setPending(account.id);
    setDialogError("");
    setActionError("");
    try {
      if (kind === "delete") {
        try {
          await api.delete(`/api/admin/accounts/${account.id}`, trimmed ? { body: { reason: trimmed } } : undefined);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 204)) throw error;
        }
        setState((s) => ({
          ...s,
          data: (s.data ?? []).filter((row) => row.id !== account.id),
        }));
        setNotice(`Deleted ${account.email}. That account is gone from Stayblz and Supabase Auth.`);
        onChanged?.();
      } else {
        const status = kind === "suspend" ? "suspended" : "active";
        await api.post(`/api/admin/accounts/${account.id}/status`, { status, reason: kind === "suspend" ? trimmed : "" });
        setNotice(
          kind === "suspend"
            ? `Suspended ${account.email}. They are signed out until restored.`
            : `Restored ${account.email}.`,
        );
        reload();
        onChanged?.();
      }
      setDialog(null);
      setReason("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The account could not be updated.";
      setDialogError(message);
    } finally {
      setPending("");
    }
  }

  if (!staff) return null;

  const searching = query.length > 0;
  const empty = !!state.data && visible.length === 0;

  return (
    <section className="panel team-card acct-accounts" aria-labelledby="admin-accounts">
      <h2 id="admin-accounts">Accounts</h2>
      <p>
        Search sign-in accounts by name or email. Suspend a fake or abusive account, restore it later, or delete it
        permanently. Superadmin accounts, your own account, and (for admins) other admin accounts stay locked.
      </p>

      <form
        className="acct-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(draft.trim());
        }}
      >
        <label className="acct-search-field">
          <span className="acct-sr">Search accounts by name or email</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={draft}
            maxLength={80}
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Search name or email"
            aria-label="Search accounts by name or email"
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-quiet acct-search-go">
          Search
        </button>
      </form>

      {notice && (
        <p className="acct-notice" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      {state.error && (
        <div className="form-error" role="alert">
          {state.error}{" "}
          <button type="button" className="btn btn-quiet" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {state.loading && !state.data && <p role="status">Loading…</p>}
      {empty && <p>{searching ? "No accounts match that name or email." : "Nothing here yet."}</p>}

      {visible.length > 0 && (
        <ul className="acct-account-list">
          {visible.map((account) => {
            const moderate = canModerateAccount(user, account);
            const busy = pending === account.id;
            return (
              <li key={account.id} className="acct-account-card">
                <div className="acct-account-main">
                  <strong>{displayName(account)}</strong>
                  <div className="acct-muted">{account.email}</div>
                  <dl className="acct-account-meta">
                    <div>
                      <dt>Role</dt>
                      <dd>{roleLabel(account.role)}</dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd>
                        <span className={`acct-badge${account.status === "active" ? " is-off" : " is-warn"}`}>
                          {account.status === "active" ? "Active" : "Suspended"}
                        </span>
                        {account.statusReason && <div className="acct-muted">{account.statusReason}</div>}
                      </dd>
                    </div>
                    <div>
                      <dt>Created</dt>
                      <dd>{fmtDate(account.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>2-step</dt>
                      <dd>
                        {account.mfaEnabled === null ? (
                          <span className="acct-muted">Unknown</span>
                        ) : (
                          <span
                            className={`acct-badge${account.mfaEnabled ? "" : account.role !== "member" ? " is-warn" : " is-off"}`}
                          >
                            {account.mfaEnabled ? "On" : "Off"}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
                {moderate && (
                  <div className="acct-account-actions">
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={!!pending}
                      onClick={() => openDialog(account, account.status === "active" ? "suspend" : "restore")}
                    >
                      {busy
                        ? "Saving…"
                        : account.status === "active"
                          ? `Suspend ${account.email}`
                          : `Restore ${account.email}`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={!!pending}
                      onClick={() => openDialog(account, "delete")}
                    >
                      {`Delete ${account.email}`}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {dialog && (
        <Modal
          label={
            dialog.kind === "delete"
              ? "Delete account"
              : dialog.kind === "suspend"
                ? "Suspend account"
                : "Restore account"
          }
          role="alertdialog"
          className="modal-sm gx-layer acct-account-dialog"
          describedBy="acct-account-dialog-text"
          onClose={closeDialog}
        >
          <div className={`dlg dlg-confirm${dialog.kind === "delete" || dialog.kind === "suspend" ? " is-danger" : ""}`}>
            <span className="dlg-confirm-icon" aria-hidden="true">
              {dialog.kind === "restore" ? "?" : "!"}
            </span>
            <h2 className="dlg-title">
              {dialog.kind === "delete"
                ? "Delete this account?"
                : dialog.kind === "suspend"
                  ? "Suspend this account?"
                  : "Restore this account?"}
            </h2>
            <div className="dlg-text" id="acct-account-dialog-text">
              <p>
                <strong>{displayName(dialog.account)}</strong>
                <br />
                {dialog.account.email}
              </p>
              {dialog.kind === "delete" ? (
                <p>
                  This deletion is permanent. It removes the user from Stayblz and from Supabase Auth. They will not be
                  able to sign in again with this account.
                </p>
              ) : dialog.kind === "suspend" ? (
                <p>They will be signed out and blocked until the account is restored.</p>
              ) : (
                <p>They will be able to sign in again.</p>
              )}
            </div>
            {dialog.kind !== "restore" && (
              <label className="acct-reason">
                <span>Reason (optional)</span>
                <textarea
                  value={reason}
                  maxLength={300}
                  rows={3}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={!!pending}
                />
              </label>
            )}
            {dialogError && (
              <p className="form-error" role="alert">
                {dialogError}
              </p>
            )}
            <div className="dlg-actions">
              <button type="button" className="btn btn-quiet" data-autofocus onClick={closeDialog} disabled={!!pending}>
                Cancel
              </button>
              <button
                type="button"
                className={`btn ${dialog.kind === "restore" ? "btn-primary" : "btn-danger"}`}
                onClick={() => void confirmDialog()}
                disabled={!!pending}
              >
                {pending
                  ? dialog.kind === "delete"
                    ? "Deleting…"
                    : "Saving…"
                  : dialog.kind === "delete"
                    ? "Delete account"
                    : dialog.kind === "suspend"
                      ? "Suspend account"
                      : "Restore account"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
