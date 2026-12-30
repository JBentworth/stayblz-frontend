import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import "../components/account/account.css";
import { fmtDate, fmtDateTime } from "../appTime";
import ClaimsQueue, { EvidenceQueue, TransfersQueue } from "../care/ClaimsQueue";
import BreedingAgentQueue from "../components/stallions/BreedingAgentQueue";
import { useFeatures } from "../features/flags";
import AccountsPanel, { type AccountRow } from "./admin/AccountsPanel";
import { canOpenChallengeAdmin } from "../challenge/adminAccess";

type Load<T> = { data: T | null; loading: boolean; error: string };
type StableRow = { id: string; name: string; created_at: string };
type EventRow = {
  id: string;
  accountId: string | null;
  actorId: string | null;
  event: string;
  createdAt: string;
};

const eventLabels: Record<string, string> = {
  "account.created": "Account created",
  "account.role_changed": "Role changed",
  "account.status_changed": "Status changed",
  "account.view_changed": "View changed",
  "auth.signed_in": "Signed in",
  "auth.password_changed": "Password changed",
  "auth.mfa_enabled": "2-step login turned on",
  "auth.mfa_disabled": "2-step login turned off",
  "auth.mfa_passed": "2-step code accepted",
  "auth.mfa_failed": "Wrong 2-step code",
};

/** Loads one admin list; keeps the last good data visible when a reload fails. */
function useAdminList<T>(path: string, pick: (body: Record<string, unknown>) => T, enabled: boolean) {
  const [state, setState] = useState<Load<T>>({ data: null, loading: enabled, error: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    api
      .get<Record<string, unknown>>(path, { signal: controller.signal })
      .then((body) => {
        if (!controller.signal.aborted) setState({ data: pick(body), loading: false, error: "" });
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
    // `pick` is a fixed mapper per call site, so it is not a dependency.
  }, [path, enabled, attempt]);
  return { ...state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}

function ListState({ loading, error, empty, retry }: { loading: boolean; error: string; empty: boolean; retry: () => void }) {
  if (error)
    return (
      <div className="form-error" role="alert">
        {error}{" "}
        <button type="button" className="btn btn-quiet" onClick={retry}>
          Try again
        </button>
      </div>
    );
  if (loading) return <p role="status">Loading…</p>;
  if (empty) return <p>Nothing here yet.</p>;
  return null;
}

export default function Administration() {
  const { user } = useAuth();
  const superadmin = canUse(user, "superadmin");
  const staff = canUse(user, "admin");
  const stables = useAdminList<StableRow[]>("/api/admin/stables", (b) => b.stables as StableRow[], true);
  const events = useAdminList<EventRow[]>("/api/admin/events", (b) => b.events as EventRow[], superadmin);
  const flags = useFeatures();
  const [accountIndex, setAccountIndex] = useState<AccountRow[]>([]);

  const nameFor = (id: string | null) =>
    id ? (accountIndex.find((a) => a.id === id)?.email ?? "Unknown account") : "Database owner";

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">{superadmin ? "Superadmin" : "Admin"}</div>
        <h1>Administration</h1>
        <p className="sub">
          Platform tools. Private stable records and conversations still require membership; no admin role opens
          them.
        </p>
      </header>

      <div id="care-admin">
        {flags.ownershipStates && <ClaimsQueue />}
        {flags.transfers && <TransfersQueue />}
        {(flags.breedConfirmation || flags.registryFilings) && <EvidenceQueue />}
      </div>

      {canOpenChallengeAdmin(user) && (
        <section className="panel team-card" aria-labelledby="admin-challenge">
          <h2 id="admin-challenge">Racing Challenge</h2>
          <p>Program settings, slots, nominations, verification, results sync, and payouts for the Supreme Q Racing Challenge.</p>
          <Link className="btn btn-primary" to="/challenge/admin">
            Open Challenge admin
          </Link>
        </section>
      )}

      {flags.nominationsCalendar && (
        <section className="panel team-card" aria-labelledby="admin-nominations">
          <h2 id="admin-nominations">Nominations</h2>
          <p>Draft races, deadlines, and payees, a CSV staged for review, and corrections from members.</p>
          <Link className="btn btn-primary" to="/admin/nominations">
            Open nominations
          </Link>
        </section>
      )}

      <section className="panel team-card" aria-labelledby="admin-billing">
        <h2 id="admin-billing">Billing</h2>
        <p>Revenue, payments and refunds, plans and prices, promo codes, free access, and Stayblz's fees.</p>
        <Link className="btn btn-primary" to="/admin/billing">
          Open billing admin
        </Link>
      </section>

      <section className="panel team-card" aria-labelledby="admin-ai-usage">
        <h2 id="admin-ai-usage">Stayblz AI usage</h2>
        <p>Runs and accounts per feature this month, repeat accounts, and follow-on counts. Members do not see this.</p>
        <Link className="btn btn-primary" to="/admin/ai-usage">
          Open Stayblz AI usage
        </Link>
      </section>

      <section className="panel team-card" aria-labelledby="admin-jameson">
        <h2 id="admin-jameson">Jameson feedback</h2>
        <p>Customer messages from chats where Jameson is on, with status and a confirmed progress post.</p>
        <Link className="btn btn-primary" to="/admin/jameson">
          Open Jameson feedback
        </Link>
      </section>

      <section className="panel team-card" aria-labelledby="admin-stallions">
        <h2 id="admin-stallions">Stallions</h2>
        <p>Unclaimed listings from public farm information, claims waiting for review, and roster import.</p>
        <p>
          <Link className="btn btn-primary" to="/stallions/admin/unclaimed">
            Unclaimed listings
          </Link>{" "}
          <Link className="btn btn-quiet" to="/stallions/admin/claims">
            Claims
          </Link>{" "}
          <Link className="btn btn-quiet" to="/stallions/admin/import">
            Import
          </Link>
        </p>
        {flags.stallionBreedingReport && <BreedingAgentQueue />}
      </section>

      {superadmin && (
        <section className="panel team-card" aria-labelledby="admin-auctions">
          <h2 id="admin-auctions">Auctions</h2>
          <p>Review suggested matches between sale hips and Stayblz horses, and send a sale to be read.</p>
          <Link className="btn btn-primary" to="/admin/auction">
            Open auction tools
          </Link>
        </section>
      )}

      {staff && <AccountsPanel onAccountsChange={setAccountIndex} onChanged={events.reload} />}

      {superadmin && (
        <section className="panel team-card" aria-labelledby="admin-activity">
          <h2 id="admin-activity">Account activity</h2>
          <p>The latest 100 security events. This log can't be edited or deleted.</p>
          <ListState
            loading={events.loading && !events.data}
            error={events.error}
            empty={!!events.data && events.data.length === 0}
            retry={events.reload}
          />
          {events.data && events.data.length > 0 && (
            <div className="acct-table-wrap">
              <table className="acct-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">What</th>
                    <th scope="col">Account</th>
                    <th scope="col">By</th>
                  </tr>
                </thead>
                <tbody>
                  {events.data.map((event) => (
                    <tr key={event.id}>
                      <td>{fmtDateTime(event.createdAt)}</td>
                      <td>{eventLabels[event.event] ?? event.event}</td>
                      <td>{nameFor(event.accountId)}</td>
                      <td>{event.actorId === event.accountId ? "Themselves" : nameFor(event.actorId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="panel team-card" aria-labelledby="admin-stables">
        <h2 id="admin-stables">Registered stables</h2>
        <ListState
          loading={stables.loading && !stables.data}
          error={stables.error}
          empty={!!stables.data && stables.data.length === 0}
          retry={stables.reload}
        />
        {stables.data && stables.data.length > 0 && (
          <ul className="team-list">
            {stables.data.map((s) => (
              <li key={s.id}>
                <strong>{s.name}</strong>
                <span>{fmtDate(s.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
