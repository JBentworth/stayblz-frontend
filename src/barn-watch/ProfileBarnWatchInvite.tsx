import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useConfirm } from "../components/ui/Confirm";
import { inviteWatchMember, listWatchInviteTargets } from "./api";
import type { WatchInviteTargetBarn, WatchPersonStatus } from "./types";

function chipFor(barns: WatchInviteTargetBarn[]): WatchPersonStatus | "" {
  if (barns.some((row) => row.canInvite)) return "";
  if (barns.some((row) => row.status === "invited")) return "invited";
  if (barns.some((row) => row.status === "viewer")) return "viewer";
  if (barns.some((row) => row.status === "member")) return "member";
  return "";
}

export default function ProfileBarnWatchInvite({
  userId,
  displayName,
  hidden,
}: {
  userId: string;
  displayName: string;
  hidden: boolean;
}) {
  const confirm = useConfirm();
  const [barns, setBarns] = useState<WatchInviteTargetBarn[]>([]);
  const [ready, setReady] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (hidden) {
      setBarns([]);
      setReady(true);
      return;
    }
    const controller = new AbortController();
    setReady(false);
    void listWatchInviteTargets(userId, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setBarns(next.user ? next.barns : []);
        setError("");
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setBarns([]);
        if (!(caught instanceof ApiError && (caught.status === 404 || caught.status === 403))) {
          setError(caught instanceof ApiError ? caught.message : "");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, [hidden, userId]);

  if (hidden || !ready) return null;
  const inviteable = barns.filter((row) => row.canInvite);
  const chip = chipFor(barns);
  if (!inviteable.length && !chip) return error ? <p className="cm-error" role="alert">{error}</p> : null;

  const send = async (barn: WatchInviteTargetBarn) => {
    const ok = await confirm({
      title: `Invite ${displayName} to watch ${barn.barnName} cameras?`,
      confirmLabel: "Send",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await inviteWatchMember(barn.barnId, userId);
      setBarns((rows) =>
        rows.map((row) => (row.barnId === barn.barnId ? { ...row, status: "invited", canInvite: false } : row)),
      );
      setPicking(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  if (!inviteable.length) {
    const label = chip === "invited" ? "Invited" : chip === "viewer" ? "Viewer" : "Member";
    return (
      <span className="cm-btn bw-profile-status" aria-label={label}>
        {label}
      </span>
    );
  }

  return (
    <div className="bw-profile-invite">
      <button
        type="button"
        className="cm-btn"
        disabled={busy}
        onClick={() => {
          if (inviteable.length === 1) void send(inviteable[0]!);
          else setPicking((open) => !open);
        }}
      >
        {busy ? "Sending…" : "Invite to Barn Watch"}
      </button>
      {picking ? (
        <div className="bw-profile-barns" role="listbox" aria-label="Choose a barn">
          {inviteable.map((barn) => (
            <button key={barn.barnId} type="button" className="cm-btn" disabled={busy} onClick={() => void send(barn)}>
              {barn.barnName}
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="cm-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
