import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import Modal from "../components/Modal";
import { watchGroupsApi, type WatchGroupSummary } from "./api";
import "./watch-groups.css";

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
  const [target, setTarget] = useState("20000");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    const controller = new AbortController();
    void watchGroupsApi.list(controller.signal).then((answer) => {
      if (controller.signal.aborted) return;
      setGroups(answer.groups);
      setGroupId(answer.groups[0]?.id ?? "");
    }).catch(() => {
      if (!controller.signal.aborted) setError("Groups could not be loaded.");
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
        <Modal onClose={() => setOpen(false)} label={`Add ${horseName} to a group`}>
          <div className="wg-form">
            <h2>Add {horseName}</h2>
            {groups.length === 0 ? <p className="wg-note">Create a group first from Watch groups.</p> : null}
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
              <input inputMode="numeric" value={target} onChange={(event) => setTarget(event.target.value)} />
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
                className="btn-primary"
                disabled={busy || !groupId}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  const price = Number(String(target).replace(/[$,]/g, ""));
                  void watchGroupsApi
                    .addHorse(groupId, {
                      horseName,
                      horseKey,
                      code: code || undefined,
                      targetClaimUsd: Number.isFinite(price) ? price : null,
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
              <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>Close</button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
