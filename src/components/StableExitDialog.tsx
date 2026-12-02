import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { Stable, Teammate } from "../workspace";
import Modal from "./Modal";
import DialogHead from "./ui/DialogHead";

/** GET /api/workspaces/deletion: what deleting would remove, and what stands in the way. */
interface Deletion {
  members: number;
  horses: number;
  virtualHorses: number;
  posts: number;
  chats: number;
  unpaidInvoices: number;
  blocked: string | null;
  blockedReason: string | null;
}

const some = (n: number, one: string, many = one + "s") => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * The owner's two ways out of a stable: hand it over to a teammate and leave, or delete it permanently.
 * Every request names the stable the dialog was opened for, whatever is selected elsewhere by then.
 */
export default function StableExitDialog({
  stable,
  members,
  onClose,
  onDone,
}: {
  stable: Stable;
  members: Teammate[];
  onClose: () => void;
  onDone: (notice: string) => void;
}) {
  const others = members.filter((m) => m.role !== "owner");
  const [way, setWay] = useState<"transfer" | "delete" | null>(null);
  const [memberId, setMemberId] = useState("");
  const [typed, setTyped] = useState("");
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loading = useRef<AbortController | null>(null);
  const options = useMemo(() => ({ headers: { "X-Stayblz-Stable": stable.id } }), [stable.id]);
  const newOwner = others.find((m) => m.id === memberId);

  const load = useCallback(async () => {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setDeletion(null);
    setLoadError("");
    try {
      const found = await api.get<Deletion>("/api/workspaces/deletion", { ...options, signal: controller.signal });
      if (!controller.signal.aborted) setDeletion(found);
    } catch (reason) {
      if (!controller.signal.aborted)
        setLoadError(reason instanceof Error ? reason.message : "This stable's details could not be loaded.");
    }
  }, [options]);
  useEffect(() => () => loading.current?.abort(), []);

  function choose(next: "transfer" | "delete") {
    setWay(next);
    setError("");
    if (next === "delete") void load();
  }
  const ready =
    way === "transfer"
      ? Boolean(newOwner)
      : way === "delete" && Boolean(deletion) && !deletion?.blocked && typed.trim() === stable.name.trim();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      if (way === "transfer") {
        await api.post("/api/workspaces/transfer", { memberId }, options);
        onDone(`${newOwner?.displayName} now owns ${stable.name}. You have left the stable.`);
      } else {
        await api.post("/api/workspaces/delete", { name: typed.trim() }, options);
        onDone(`${stable.name} was deleted.`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The change could not be saved.");
      setBusy(false);
    }
  }
  const close = busy ? undefined : onClose;

  return (
    <Modal label="Leave or delete this stable" onClose={close ?? (() => undefined)} className="gx-layer sx-dialog">
      <DialogHead kicker={stable.name} title="Leave or delete this stable" onClose={close} />
      <form className="dlg sx-form" onSubmit={submit}>
        <fieldset className="sx-ways" disabled={busy}>
          <legend className="sr-only">What would you like to do?</legend>
          <label className={`sx-way${others.length ? "" : " is-off"}`}>
            <input
              type="radio"
              name="stable-exit"
              checked={way === "transfer"}
              disabled={!others.length}
              onChange={() => choose("transfer")}
            />
            <span>
              <strong>Hand over and leave</strong>
              <small>
                {others.length
                  ? "A teammate becomes the owner. The stable and its records stay."
                  : "Nobody else is on this team yet. Invite someone first to hand it over."}
              </small>
            </span>
          </label>
          <label className="sx-way is-danger">
            <input type="radio" name="stable-exit" checked={way === "delete"} onChange={() => choose("delete")} />
            <span>
              <strong>Delete permanently</strong>
              <small>The stable and everything in it is removed for the whole team.</small>
            </span>
          </label>
        </fieldset>

        {way === "transfer" && (
          <div className="sx-detail">
            <label className="sx-field">
              <span>New owner</span>
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)} disabled={busy} required>
                <option value="">Choose a teammate</option>
                {others.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} · {m.role}
                  </option>
                ))}
              </select>
            </label>
            <ul className="sx-list">
              <li>This happens right away. To come back, the owner or a manager has to invite you.</li>
              <li>You lose access to its inventory, tracker, team chats and Barn office.</li>
              <li>Any Barn office balance stays with the stable. Your payout bank is removed, so the new owner adds their own.</li>
              <li>Invitations you sent that are still open are cancelled.</li>
            </ul>
          </div>
        )}

        {way === "delete" && (
          <div className="sx-detail">
            {loadError ? (
              <div className="form-error" role="alert">
                <p>{loadError}</p>
                <button type="button" className="btn btn-quiet" onClick={() => void load()}>
                  Try again
                </button>
              </div>
            ) : !deletion ? (
              <p role="status">Checking what's in this stable…</p>
            ) : deletion.blocked ? (
              <div className="sx-blocked" role="alert">
                <strong>This stable can't be deleted yet</strong>
                <p>{deletion.blockedReason ?? "Its Barn office still has money to settle."}</p>
                <Link className="btn btn-quiet" to="/workspace/billing">
                  Open Barn office
                </Link>
              </div>
            ) : (
              <>
                <p>This removes, for everyone on the team:</p>
                <ul className="sx-list">
                  <li>Inventory and tracker: {some(deletion.horses, "horse")}, with photos and training records</li>
                  <li>Virtual Stayblz: {some(deletion.virtualHorses, "tracked horse")} on the stable's list</li>
                  <li>
                    Team: {some(deletion.members, "member")} (including you), {some(deletion.chats, "team chat")},{" "}
                    {some(deletion.posts, "feed post")}
                  </li>
                  <li>
                    Barn office: clients, charges, drafts and payment setup
                    {deletion.unpaidInvoices > 0 && `. ${some(deletion.unpaidInvoices, "unpaid invoice")} will be cancelled`}
                  </li>
                </ul>
                <p>Clients keep the bills and receipts you already sent. Nobody's own account is affected.</p>
                <label className="sx-field">
                  <span>
                    Type <b>{stable.name}</b> to confirm
                  </span>
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    disabled={busy}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                </label>
                <p className="sx-final">This can't be undone.</p>
              </>
            )}
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {way && (
            <button type="submit" className="btn btn-danger" disabled={!ready || busy}>
              {way === "transfer" ? (busy ? "Handing over…" : "Hand over and leave") : busy ? "Deleting…" : "Delete stable"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
