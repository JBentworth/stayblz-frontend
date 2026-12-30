import { useEffect, useState } from "react";
import { connectLabel, followLabel, type FriendStatus, type NewMember } from "./contract";
import { connectMember, followMember, loadMemberState } from "./api";

/** One-tap Connect and Follow. Labels update in place: Requested, Connected, Following. */
export default function NewMemberActions({
  member,
  compact = false,
  onChange,
}: {
  member: NewMember;
  compact?: boolean;
  onChange?: (next: NewMember) => void;
}) {
  const [state, setState] = useState(member);
  const [connectBusy, setConnectBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setState(member);
  }, [member]);

  useEffect(() => {
    const controller = new AbortController();
    void loadMemberState(member.id, member, controller.signal).then((next) => {
      if (controller.signal.aborted) return;
      setState((current) => {
        const merged = {
          ...next,
          isFollowing: current.isFollowing || next.isFollowing,
          friendStatus: current.friendStatus !== "none" ? current.friendStatus : next.friendStatus,
        };
        onChange?.(merged);
        return merged;
      });
    });
    return () => controller.abort();
  }, [member.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = (patch: Partial<NewMember> | ((current: NewMember) => NewMember)) => {
    setState((current) => {
      const next = typeof patch === "function" ? patch(current) : { ...current, ...patch };
      onChange?.(next);
      return next;
    });
  };

  async function connect() {
    if (connectBusy || !state.canConnect || state.friendStatus === "outgoing" || state.friendStatus === "friends") return;
    const previous = state.friendStatus;
    const optimistic: FriendStatus = previous === "incoming" ? "friends" : "outgoing";
    apply({ friendStatus: optimistic });
    setConnectBusy(true);
    setError("");
    try {
      const status = await connectMember(state.id, previous);
      apply({ friendStatus: status });
    } catch {
      apply({ friendStatus: previous });
      setError("Connect didn't work. Try again.");
    } finally {
      setConnectBusy(false);
    }
  }

  async function follow() {
    if (followBusy || state.isFollowing || !state.canFollow) return;
    apply({ isFollowing: true });
    setFollowBusy(true);
    setError("");
    try {
      const answer = await followMember(state.id, true);
      apply({ isFollowing: answer.isFollowing });
    } catch {
      apply({ isFollowing: false });
      setError("Follow didn't work. Try again.");
    } finally {
      setFollowBusy(false);
    }
  }

  const connectDone = state.friendStatus === "outgoing" || state.friendStatus === "friends";
  return (
    <div className={`nm-actions${compact ? " is-compact" : ""}`}>
      <button
        type="button"
        className={`nm-btn${connectDone ? " is-done" : " is-primary"}`}
        disabled={connectBusy || connectDone || !state.canConnect}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void connect();
        }}
      >
        {connectBusy ? "Connecting…" : connectLabel(state.friendStatus)}
      </button>
      <button
        type="button"
        className={`nm-btn${state.isFollowing ? " is-done" : ""}`}
        disabled={followBusy || state.isFollowing || !state.canFollow}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void follow();
        }}
      >
        {followBusy ? "Following…" : followLabel(state.isFollowing)}
      </button>
      {error && <p className="nm-error" role="alert">{error}</p>}
    </div>
  );
}
