import { useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import { useConfirm } from "../../ui/Confirm";
import { asSentence, dateText, money } from "../billingApi";
import { useLoad } from "../useLoad";
import { adminApi, type AdminSettings, type AdminStable, type BlockedBuyer } from "./adminApi";

/**
 * Billing admin controls: pausing every card and bank payment, pausing one stable or holding its payouts (superadmins),
 * and letting someone buy from Stayblz again after a disputed payment (any admin). The API checks the role on each one.
 */

const DISPUTE_WORDS: Record<string, string> = { needs_response: "dispute open", under_review: "dispute under review", lost: "dispute lost" };

/** Top of every Billing admin page while payments are paused, so nobody forgets they are. */
export function PausedBanner({ settings }: { settings: AdminSettings }) {
  if (!settings.paused) return null;
  return (
    <div className="bl-card-note" role="status">
      <strong>All card and bank payments are paused{settings.pausedAt ? ` since ${dateText(settings.pausedAt)}` : ""}</strong>
      <p className="bl-muted">
        {settings.pauseNote ? `${asSentence(settings.pauseNote)} ` : ""}Plans keep working but don't renew until payments are back on. <Link to="/admin/billing/settings">Open Fees & settings</Link> to turn them back on.
      </p>
    </div>
  );
}

/** "Taking payments: On / Paused", with the switch for superadmins (a row in Fees & settings). */
export function PauseRow({ settings, superadmin, onChanged }: { settings: AdminSettings; superadmin: boolean; onChanged: () => void }) {
  const confirm = useConfirm();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paused = settings.paused === true;

  async function change(on: boolean, note: string) {
    setBusy(true);
    setError("");
    try {
      await adminApi.pause(on, note);
      setAsking(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <span className="bl-list-main">
        <strong>Taking payments: {paused ? "Paused" : "On"}</strong>
        <small>
          {paused
            ? `No card or bank payment is taken for plans, featured listings, stable bills or pay links${settings.pauseNote ? ` (${settings.pauseNote})` : ""}. Refunds still work.`
            : "Pause everything at once if something looks wrong: plans, featured listings, stable bills and pay links."}
          {!superadmin && " Only a superadmin can change this."}
        </small>
        {error && !asking && <small className="bl-error" role="alert">{error}</small>}
      </span>
      {superadmin && (
        <button
          type="button"
          className={paused ? "btn btn-primary" : "btn btn-quiet"}
          disabled={busy}
          onClick={async () => {
            setError("");
            if (!paused) return setAsking(true);
            const ok = await confirm({ title: "Turn payments back on?", message: "People can pay and buy again. Renewals and autopay that waited are charged within a few minutes.", confirmLabel: "Turn on" });
            if (ok) await change(false, "");
          }}
        >
          {busy && !asking ? "Saving…" : paused ? "Turn payments on" : "Pause payments"}
        </button>
      )}
      {asking && <PauseDialog busy={busy} error={error} onClose={() => setAsking(false)} onPause={(note) => void change(true, note)} />}
    </li>
  );
}

function PauseDialog({ busy, error, onClose, onPause }: { busy: boolean; error: string; onClose: () => void; onPause: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <Modal label="Pause all payments" onClose={busy ? () => undefined : onClose} className="gx-layer bl-dialog">
      <DialogHead kicker="BILLING" title="Pause all payments?" onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-form"
        onSubmit={(e) => {
          e.preventDefault();
          onPause(note.trim());
        }}
      >
        <p>Nobody can pay by card or bank for plans, featured listings, stable bills or pay links until you turn payments back on.</p>
        <ul className="bl-plain">
          <li>Nobody loses a plan: renewals and autopay wait.</li>
          <li>Refunds, payouts and payments that already started still finish.</li>
          <li>Stables can still record cash and cheques.</li>
        </ul>
        <label className="bl-field">
          <span className="ld-label">
            Note for other admins <em>Optional</em>
          </span>
          <input value={note} maxLength={200} disabled={busy} onChange={(e) => setNote(e.target.value)} placeholder="Checking something with Stripe" data-autofocus />
        </label>
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {busy ? "Pausing…" : "Pause payments"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Who can't buy from Stayblz because of a disputed payment, with one button to let them buy again (any admin). */
export function BlockedBuyers() {
  const list = useLoad(() => adminApi.blockedBuyers().then((r) => r.people), []);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const people = Array.isArray(list.data) ? list.data : [];
  const nameOf = (p: BlockedBuyer) => p.name || p.email || "This person";

  async function allow(p: BlockedBuyer) {
    setBusy(p.accountId);
    setError("");
    setNotice("");
    try {
      await adminApi.allowBuying(p.accountId);
      setNotice(`${nameOf(p)} can buy from Stayblz again. They've been told.`);
      await list.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy("");
    }
  }

  if (list.error && !list.data)
    return (
      <p className="bl-error" role="alert">
        The list of people blocked from buying couldn't be loaded.{" "}
        <button type="button" className="bl-link" onClick={() => void list.reload()}>
          Try again
        </button>
      </p>
    );
  if (!people.length && !notice) return null;
  return (
    <section className="bl-card gx-glass" aria-labelledby="ab-blocked-h">
      <h2 id="ab-blocked-h">Blocked from buying</h2>
      <p className="bl-muted">They disputed a payment to Stayblz, so they can't buy plans or featured listings. They can still pay their stable's bills.</p>
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
      {people.length > 0 && (
        <ul className="bl-list">
          {people.map((p) => (
            <li key={p.accountId}>
              <span className="bl-list-main">
                <strong>{nameOf(p)}</strong>
                {p.name && p.email && <small>{p.email}</small>}
                {p.disputes.map((d, i) => (
                  <small key={`${d.invoiceNumber}-${i}`}>
                    {money(d.amount)}
                    {d.for ? ` for ${d.for}` : ""} · {DISPUTE_WORDS[d.status] ?? "disputed"} · {dateText(d.at)}
                  </small>
                ))}
              </span>
              <button type="button" className="btn btn-primary" disabled={!!busy} aria-label={`Allow ${nameOf(p)} to buy again`} onClick={() => void allow(p)}>
                {busy === p.accountId ? "Allowing…" : "Allow buying again"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {people.some((p) => p.disputes.some((d) => d.status !== "lost")) && <p className="bl-hint">If an open dispute is lost later, buying is blocked again.</p>}
    </section>
  );
}

const LIST_LIMIT = 50;

/** Every stable set up for payments: what it can do, and pausing its payments or holding its payouts (superadmins). */
export function AdminStables({ superadmin }: { superadmin: boolean }) {
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const list = useLoad(() => adminApi.stables(search).then((r) => r.stables), [search]);
  const [editing, setEditing] = useState<AdminStable | null>(null);
  const [notice, setNotice] = useState("");
  const stables = Array.isArray(list.data) ? list.data : null;
  return (
    <section className="bl-card gx-glass" aria-labelledby="ab-stables-h">
      <h2 id="ab-stables-h">Stables</h2>
      <p className="bl-muted">
        Pause one stable's card and bank payments, or hold its payouts, without touching the others. {superadmin ? "Its owner and managers are told why." : "Only a superadmin can change these."}
      </p>
      <form
        className="bl-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setNotice("");
          setSearch(typed.trim());
        }}
      >
        <label className="bl-field">
          <span>Find a stable</span>
          <span className="bl-input-with">
            <input type="search" value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} placeholder="Stable name" />
            <button type="submit" className="btn btn-quiet">
              Search
            </button>
          </span>
        </label>
      </form>
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      {list.error && (
        <p className="bl-error" role="alert">
          {list.error}{" "}
          <button type="button" className="bl-link" onClick={() => void list.reload()}>
            Try again
          </button>
        </p>
      )}
      {!stables ? (
        !list.error && <p className="bl-muted" role="status">Loading…</p>
      ) : stables.length === 0 ? (
        <p className="bl-muted">{search ? "No stable with that name has set up payments." : "No stable has set up payments yet."}</p>
      ) : (
        <ul className="bl-list">
          {stables.map((s) => (
            <li key={s.id}>
              <span className="bl-list-main">
                <strong>
                  {s.name} {s.paymentsPaused && <span className="bl-pill is-danger">Payments paused</span>} {s.payoutsHeld && <span className="bl-pill is-danger">Payouts held</span>}{" "}
                  {!s.canTakePayments && !s.paymentsPaused && <span className="bl-pill is-warn">Setup not finished</span>}
                </strong>
                <small>
                  {money(s.available)} ready to pay out · {money(s.pending)} on its way
                </small>
                {s.note && (
                  <small>
                    Reason: {s.note}
                    {s.since ? ` (since ${dateText(s.since)})` : ""}
                  </small>
                )}
              </span>
              {superadmin && (
                <button type="button" className="btn btn-quiet" aria-label={`Pause or hold ${s.name}`} onClick={() => setEditing(s)}>
                  {s.paymentsPaused || s.payoutsHeld ? "Change" : "Pause or hold"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {stables?.length === LIST_LIMIT && <p className="bl-hint">The first {LIST_LIMIT} are shown. Search by name to find another one.</p>}
      {editing && (
        <HoldDialog
          stable={editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setNotice(message);
            void list.reload();
          }}
        />
      )}
    </section>
  );
}

function HoldDialog({ stable, onClose, onSaved }: { stable: AdminStable; onClose: () => void; onSaved: (message: string) => void }) {
  const [payments, setPayments] = useState(stable.paymentsPaused);
  const [payouts, setPayouts] = useState(stable.payoutsHeld);
  const [note, setNote] = useState(stable.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const any = payments || payouts;
  return (
    <Modal label={`Pause or hold ${stable.name}`} onClose={busy ? () => undefined : onClose} className="gx-layer bl-dialog">
      <DialogHead kicker="STABLE" title={stable.name} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (any && !note.trim()) return setError("Write a short reason. The stable's owner and managers see it.");
          setBusy(true);
          setError("");
          try {
            await adminApi.holdStable(stable.id, { payments, payouts, note: any ? note.trim() : "" });
            onSaved(any ? `${stable.name}: ${[payments && "payments are paused", payouts && "payouts are held"].filter(Boolean).join(" and ")}.` : `${stable.name} can take payments and pay out again.`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "It couldn't be saved. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="bl-check">
          <input type="checkbox" checked={payments} disabled={busy} onChange={(e) => setPayments(e.target.checked)} />
          <span>Pause card and bank payments (clients can't pay this stable through Stayblz)</span>
        </label>
        <label className="bl-check">
          <input type="checkbox" checked={payouts} disabled={busy} onChange={(e) => setPayouts(e.target.checked)} />
          <span>Hold payouts (the money stays on the stable's balance)</span>
        </label>
        {any && (
          <label className="bl-field">
            <span>Reason (the stable's owner and managers see this)</span>
            <input value={note} maxLength={200} disabled={busy} aria-invalid={(!!error && !note.trim()) || undefined} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        <p className="bl-hint">Refunds still work, and payments that already started still finish.</p>
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={any ? "btn btn-danger" : "btn btn-primary"} disabled={busy || (payments === stable.paymentsPaused && payouts === stable.payoutsHeld && note === stable.note)}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
