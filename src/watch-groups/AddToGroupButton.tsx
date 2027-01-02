import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { watchGroupsApi, type WatchGroupSummary } from "./api";
import "./watch-groups.css";

function formatUsdInput(raw: string) {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  return `$${Number(digits).toLocaleString("en-US")}`;
}

function parseUsdInput(raw: string) {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

export default function AddToGroupButton({
  horseName,
  horseKey,
  code,
  className,
}: {
  horseName: string;
  horseKey: string;
  code?: string | null;
  className?: string;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<WatchGroupSummary[]>([]);
  const [groupId, setGroupId] = useState("");
  const [target, setTarget] = useState("$20,000");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [groupsReady, setGroupsReady] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    const controller = new AbortController();
    setGroupsReady(false);
    void watchGroupsApi.list(controller.signal).then((answer) => {
      if (controller.signal.aborted) return;
      setGroups(answer.groups);
      setGroupId(answer.groups[0]?.id ?? "");
      setGroupsReady(true);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("Groups could not be loaded.");
        setGroupsReady(true);
      }
    });
    return () => controller.abort();
  }, [open, user]);

  if (!user) return null;

  return (
    <>
      <button
        type="button"
        className={className ?? "btn-quiet"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
          setDone(false);
          setError("");
        }}
      >
        Add to group
      </button>
      {open ? (
        <Modal onClose={() => setOpen(false)} label={`Add ${horseName} to a group`} className="gx-glass wg-add-sheet">
          <DialogHead kicker="Watch group" title={`Add ${horseName}`} onClose={() => setOpen(false)} />
          <div className="dlg wg-form">
            {!groupsReady ? <p className="wg-note" role="status">Loading groups…</p> : groups.length === 0 ? <p className="wg-note">Create a group first from Watch groups.</p> : null}
            <label>
              Group
              <select value={groupId} onChange={(event) => setGroupId(event.target.value)}>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.name}</option>
                ))}
              </select>
            </label>
            <label>
              Target max claim price
              <input
                inputMode="numeric"
                value={target}
                onChange={(event) => setTarget(formatUsdInput(event.target.value))}
              />
            </label>
            <label>
              Why this horse
              <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Reasoning for the group" />
            </label>
            {error ? <p className="wg-error">{error}</p> : null}
            {done ? <p className="wg-note">Added to the group.</p> : null}
            <div className="wg-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !groupId}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  const price = parseUsdInput(target);
                  void watchGroupsApi
                    .addHorse(groupId, {
                      horseName,
                      horseKey,
                      code: code || undefined,
                      targetClaimUsd: price,
                      comment: comment.trim() || undefined,
                    })
                    .then(() => setDone(true))
                    .catch((err: unknown) => {
                      setError(err instanceof ApiError ? err.message : "The horse could not be added.");
                    })
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? "Adding…" : "Add horse"}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Close</button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
