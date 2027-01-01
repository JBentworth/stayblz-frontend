import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../../api";
import { errorText } from "../../community/api";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import { useConfirm } from "../../ui/Confirm";
import { dateText, money, percent } from "../billingApi";
import { useLoad } from "../useLoad";
import ClientDialog from "./ClientDialog";
import InviteClientModal from "./InviteClientModal";
import { inviteWhen, memberChatId, memberProfilePath } from "./clientStayblz";
import { useStableBilling, type Client, type HorseOwners, type StayblzInvite } from "./stableBillingApi";
import { displayHorseName } from "../../../nominations/horseName";
import QuickbooksImportLink from "./QuickbooksImportLink";

/** Clients (owners you bill), what each owes, and who owns what share of each horse. */
export default function StableClients() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [archived, setArchived] = useState(false);
  const clients = useLoad(() => billing.clients(archived).then((r) => r.clients), [billing, archived]);
  const horses = useLoad(() => billing.horses().then((r) => r.horses), [billing]);
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  const [inviting, setInviting] = useState<Client | null>(null);
  const [messagingId, setMessagingId] = useState("");
  const [owners, setOwners] = useState<HorseOwners | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function rememberInvite(clientId: string, invite: StayblzInvite) {
    clients.setData((rows) => rows?.map((row) => (row.id === clientId ? { ...row, stayblzInvite: { ...row.stayblzInvite, ...invite, status: "pending" } } : row)) ?? rows);
  }

  async function message(client: Client) {
    const member = client.stayblzMember;
    const id = member ? memberChatId(member) : "";
    if (!id || messagingId) return;
    setMessagingId(client.id);
    setError("");
    try {
      // Same call MemberProfile uses to open a one-to-one chat. The body stays empty, so no message is sent.
      const thread = await api.post<{ conversation?: { id: string } }>(`/api/messages/people/${encodeURIComponent(id)}/chat`, {});
      navigate(thread?.conversation?.id ? `/messages/${thread.conversation.id}` : "/messages");
    } catch (err) {
      setError(errorText(err, "A chat couldn't be started."));
      setMessagingId("");
    }
  }

  return (
    <>
      <section className="bl-card gx-glass" aria-labelledby="sb-clients-h">
        <div className="bl-card-head">
          <h2 id="sb-clients-h">Clients</h2>
          <div className="bl-actions">
            <button type="button" className="btn btn-quiet" aria-pressed={archived} onClick={() => setArchived((a) => !a)}>
              {archived ? "Hide archived" : "Show archived"}
            </button>
            <button type="button" className="btn bl-glass-btn" onClick={() => setEditing("new")}>
              New client
            </button>
          </div>
        </div>
        {notice && <p className="bl-ok" role="status">{notice}</p>}
        {(clients.error || error) && <p className="bl-error" role="alert">{clients.error || error}</p>}
        {!clients.data ? (
          !clients.error && <p className="bl-muted" role="status">Loading clients…</p>
        ) : clients.data.length === 0 ? (
          <div className="bl-empty">
            <strong>No clients yet</strong>
            Add the owners you bill, then give each horse its owners and shares below.
            <div className="bl-actions">
              <button type="button" className="btn bl-glass-btn" onClick={() => setEditing("new")}>
                Add a client
              </button>
              {!archived ? <QuickbooksImportLink label="Bring clients and invoices over from QuickBooks or Google Sheets" /> : null}
            </div>
          </div>
        ) : (
          <ul className="bl-list">
            {clients.data.map((c) => {
              const member = c.stayblzMember;
              const pending = !member && c.stayblzInvite?.status === "pending";
              const invitedOn = pending ? inviteWhen(c.stayblzInvite) : "";
              return (
              <li key={c.id} className="bl-client-row">
                <span className="bl-list-main">
                  <span className="bl-client-name">
                    <Link to={`/workspace/billing/clients/${c.id}`}>
                      {c.name}
                    </Link>
                    {c.archived && <span className="bl-pill">Archived</span>}
                    {member ? (
                      <Link className="bl-member-badge" to={memberProfilePath(member)}>
                        Stayblz member
                      </Link>
                    ) : null}
                    {pending ? (
                      <button type="button" className="bl-invited" onClick={() => setInviting(c)}>
                        Invited
                        {invitedOn ? <time dateTime={invitedOn}>{dateText(invitedOn)}</time> : null}
                      </button>
                    ) : null}
                  </span>
                  <small>{[c.company, c.email, c.phone].filter(Boolean).join(" · ") || "No contact details"}</small>
                </span>
                <span className="bl-amount">
                  {c.owed ? `${money(c.owed)} owed` : "Nothing owed"}
                  {c.overdue ? <small className="bl-error"> · {money(c.overdue)} overdue</small> : null}
                </span>
                <span className="bl-actions">
                  <Link className="btn btn-quiet" to={`/workspace/billing/invoices/new?clientId=${c.id}`}>
                    Invoice
                  </Link>
                  <button type="button" className="btn btn-quiet" onClick={() => setEditing(c)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={async () => {
                      const ok = await confirm({
                        title: c.archived ? `Bring back ${c.name}?` : `Archive ${c.name}?`,
                        message: c.archived ? undefined : "They're hidden from lists and new bills. Their invoices and history stay.",
                        confirmLabel: c.archived ? "Bring back" : "Archive",
                      });
                      if (!ok) return;
                      try {
                        await billing.archiveClient(c.id, !c.archived);
                        void clients.reload();
                        void horses.reload();
                      } catch (e) {
                        setError(e instanceof Error ? e.message : "That didn't work.");
                      }
                    }}
                  >
                    {c.archived ? "Bring back" : "Archive"}
                  </button>
                  {member ? (
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={!memberChatId(member) || messagingId === c.id}
                      onClick={() => void message(c)}
                    >
                      {messagingId === c.id ? "Opening…" : "Message"}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-quiet" onClick={() => setInviting(c)}>
                      Invite to Stayblz
                    </button>
                  )}
                </span>
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <SplitRulesCard clients={(clients.data ?? []).filter((c) => !c.archived)} horses={horses.data ?? []} />

      <section className="bl-card gx-glass" aria-labelledby="sb-owners-h">
        <h2 id="sb-owners-h">Who pays for each horse</h2>
        <p className="bl-muted">Owner shares split every charge for the horse. Shares under 100% leave the rest unbilled (the stable's own part).</p>
        {horses.data && horses.data.length > 0 && clients.data && clients.data.length === 0 && (
          <p className="bl-hint">
            Add a client before you can set owners.{" "}
            <button type="button" className="bl-link" onClick={() => setEditing("new")}>
              Add a client
            </button>
          </p>
        )}
        {horses.error && <p className="bl-error" role="alert">{horses.error}</p>}
        {!horses.data ? (
          !horses.error && <p className="bl-muted" role="status">Loading horses…</p>
        ) : horses.data.length === 0 ? (
          <div className="bl-empty">
            <strong>No horses in this stable</strong>
            Billing needs the horses you care for, so charges can be split by owner.
            <div className="bl-actions">
              <Link className="btn btn-quiet" to="/inventory?new=1">
                Add a horse in Inventory
              </Link>
            </div>
          </div>
        ) : (
          <ul className="bl-list">
            {horses.data.map((h) => (
              <li key={h.id}>
                <span className="bl-list-main">
                  <strong>{displayHorseName(h.name)}</strong>
                  <small>{h.owners.length ? h.owners.map((o) => `${o.name} ${percent(o.shareBps)}`).join(" · ") : "No owners yet: its charges wait"}</small>
                </span>
                <span className={`bl-pill ${h.billedBps === 10000 ? "is-ok" : h.billedBps ? "is-warn" : "is-danger"}`}>{percent(h.billedBps)} billed</span>
                <button type="button" className="btn btn-quiet" onClick={() => setOwners(h)} disabled={!clients.data?.length} title={!clients.data?.length ? "Add a client first" : undefined}>
                  Owners
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {inviting && (
        <InviteClientModal
          client={inviting}
          onClose={() => setInviting(null)}
          onInvited={(invite) => rememberInvite(inviting.id, invite)}
        />
      )}
      {editing && (
        <ClientDialog
          client={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            setEditing(null);
            setNotice(`${c.name} saved.`);
            void clients.reload();
          }}
        />
      )}
      {owners && (
        <OwnersDialog
          horse={owners}
          clients={(clients.data ?? []).filter((c) => !c.archived)}
          onClose={() => setOwners(null)}
          onSaved={() => {
            setOwners(null);
            setNotice(`Owners of ${owners.name} saved.`);
            void horses.reload();
          }}
        />
      )}
    </>
  );
}

function OwnersDialog({ horse, clients, onClose, onSaved }: { horse: HorseOwners; clients: Client[]; onClose: () => void; onSaved: () => void }) {
  const billing = useStableBilling();
  const [rows, setRows] = useState(horse.owners.length ? horse.owners.map((o) => ({ clientId: o.clientId, share: String(o.shareBps / 100) })) : [{ clientId: clients[0]?.id ?? "", share: "100" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bps = rows.map((r) => Math.round(Number(r.share) * 100));
  const total = bps.reduce((n, b) => n + (Number.isFinite(b) ? b : 0), 0);
  return (
    <Modal label={`Owners of ${displayHorseName(horse.name)}`} onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog">
      <DialogHead kicker="OWNERSHIP" title={`Who owns ${displayHorseName(horse.name)}`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (rows.some((r) => !r.clientId)) return setError("Choose a client on every row.");
          if (new Set(rows.map((r) => r.clientId)).size !== rows.length) return setError("Each client can be listed once.");
          if (bps.some((b) => !Number.isFinite(b) || b < 1 || b > 10000)) return setError("Each share is between 0.01% and 100%.");
          if (total > 10000) return setError("Shares can't add up to more than 100%.");
          setBusy(true);
          setError("");
          try {
            await billing.setOwners(horse.id, rows.map((r, i) => ({ clientId: r.clientId, shareBps: bps[i] })));
            onSaved();
          } catch (err) {
            setError(err instanceof Error ? err.message : "The owners couldn't be saved.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {rows.map((r, i) => (
          <div className="bl-row3" key={i}>
            <label className="bl-field">
              <span>Owner</span>
              <select value={r.clientId} onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, clientId: e.target.value } : x)))}>
                <option value="">Choose</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="bl-field">
              <span>Share %</span>
              <input inputMode="decimal" value={r.share} onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, share: e.target.value.replace(/[^\d.]/g, "") } : x)))} />
            </label>
            <button type="button" className="btn btn-quiet bl-row-remove" onClick={() => setRows((all) => all.filter((_, j) => j !== i))} disabled={rows.length === 1 && !horse.owners.length}>
              Remove
            </button>
          </div>
        ))}
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" onClick={() => setRows((all) => [...all, { clientId: "", share: String(Math.max(0, (10000 - total) / 100)) }])} disabled={rows.length >= 20}>
            Add owner
          </button>
          <span className={total > 10000 ? "bl-error" : "bl-muted"}>
            Total {percent(total)}
            {total < 10000 && total > 0 ? ` · the stable keeps ${percent(10000 - total)}` : ""}
          </span>
        </div>
        <p className="bl-hint">Changes apply to charges billed from now on. Invoices already made keep their shares.</p>
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : rows.length ? "Save owners" : "Remove all owners"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const SPLIT_CATEGORIES = ["training", "board", "vet", "farrier", "transport", "race_fees", "jockey", "supplies", "breeding", "sale", "other"];

function SplitRulesCard({ clients, horses }: { clients: Client[]; horses: HorseOwners[] }) {
  const billing = useStableBilling();
  const rules = useLoad(() => billing.splitRules().then((r) => r.rules).catch(() => []), [billing]);
  const [category, setCategory] = useState("vet");
  const [mode, setMode] = useState("shares");
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [effectiveOn, setEffectiveOn] = useState("");
  const [shareClient, setShareClient] = useState(clients[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!clients.some((client) => client.id === clientId) && clients[0]) setClientId(clients[0].id);
    if (!clients.some((client) => client.id === shareClient) && clients[0]) setShareClient(clients[0].id);
    if (!horses.some((horse) => horse.id === horseId) && horses[0]) setHorseId(horses[0].id);
  }, [clients, horses, clientId, shareClient, horseId]);
  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-split-h">
      <h2 id="sb-split-h">Split rules and dated shares</h2>
      <p className="bl-muted">A charge type can follow owner shares or bill one client. A dated share change applies to charges on and after that date.</p>
      <label className="bl-field">
        Charge type
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {SPLIT_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label className="bl-field">
        Split
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="shares">Owner shares</option>
          <option value="client">One client</option>
        </select>
      </label>
      {mode === "client" ? (
        <label className="bl-field">
          Client
          <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label>
      ) : null}
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => {
          setError("");
          if (mode === "client" && !clientId) {
            setError("Choose the client who pays this charge type.");
            return;
          }
          void billing.saveSplitRule({ category, mode, clientId: mode === "client" ? clientId : null })
            .then(() => { setNote("Split rule saved."); void rules.reload(); })
            .catch((caught) => setError(caught instanceof Error ? caught.message : "The split rule couldn't be saved."));
        }}
      >
        Save split rule
      </button>
      {rules.data?.length ? (
        <ul className="bl-list">
          {rules.data.map((rule) => (
            <li key={rule.category}>{rule.category}: {rule.mode === "client" ? "one client" : "owner shares"}</li>
          ))}
        </ul>
      ) : null}
      <label className="bl-field">
        Horse
        <select value={horseId} onChange={(e) => setHorseId(e.target.value)}>
          {horses.map((horse) => <option key={horse.id} value={horse.id}>{displayHorseName(horse.name)}</option>)}
        </select>
      </label>
      <label className="bl-field">
        Shares start on
        <input type="date" value={effectiveOn} onChange={(e) => setEffectiveOn(e.target.value)} />
      </label>
      <label className="bl-field">
        Owner from that date
        <select value={shareClient} onChange={(e) => setShareClient(e.target.value)}>
          {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select>
      </label>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => {
          setError("");
          if (!horseId || !shareClient) {
            setError("Choose the horse and the owner before saving dated shares.");
            return;
          }
          void billing.saveShareChange(horseId, { effectiveOn, owners: [{ clientId: shareClient, shareBps: 10000 }] })
            .then(() => setNote("Dated share change saved."))
            .catch((caught) => setError(caught instanceof Error ? caught.message : "The dated shares couldn't be saved."));
        }}
      >
        Save dated shares
      </button>
      {note ? <p className="bl-ok" role="status">{note}</p> : null}
      {error ? <p className="bl-error" role="alert">{error}</p> : null}
    </section>
  );
}
