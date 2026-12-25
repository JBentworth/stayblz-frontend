import { useEffect, useState } from "react";
import { ApiError } from "../../api";
import { noteFollow } from "../../alerts/alertContract";
import type { IndexCode } from "../stayblz-data/formfavApi";
import { useVirtualApis } from "./api";

type Target =
  | { communityHorseId: string; formfav?: undefined }
  | { formfav: { name: string; code: IndexCode }; communityHorseId?: undefined };

/**
 * One-tap Follow for a public or race-data horse. Follow here means the same thing as search Follow:
 * the horse is added to My Virtual Stayblz, so entries, scratches, and race alerts can reach this member.
 */
export default function OneTapFollowButton({
  target,
  name,
  onFollowed,
}: {
  target: Target;
  name: string;
  onFollowed?: (id: string | null) => void;
}) {
  const apis = useVirtualApis();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const communityHorseId = target.communityHorseId;
  const formfavName = target.formfav?.name;
  const formfavCode = target.formfav?.code;
  const targetKey = communityHorseId ?? `${formfavCode}|${formfavName}`;
  const stateTarget = communityHorseId
    ? { communityHorseId }
    : { formfav: { name: formfavName ?? "", code: formfavCode ?? "gallops" } };

  useEffect(() => {
    const c = new AbortController();
    setFollowing(false);
    setError("");
    apis.personal
      .state(stateTarget, c.signal)
      .then((row) => {
        if (!c.signal.aborted) setFollowing(!!row.added);
      })
      .catch(() => undefined);
    return () => c.abort();
    // stateTarget is rebuilt from the primitive ids above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apis, targetKey]);

  async function follow() {
    if (busy || following) return;
    setBusy(true);
    setError("");
    try {
      const saved = await apis.personal.add(
        communityHorseId
          ? { source: "community", communityHorseId }
          : { source: "formfav", formfavName: formfavName ?? "", formfavCode: formfavCode ?? "gallops" },
      );
      setFollowing(true);
      noteFollow();
      onFollowed?.(saved.horse.id);
    } catch (e) {
      if (e instanceof ApiError && e.code === "already_added") {
        setFollowing(true);
        const row = await apis.personal.state(stateTarget).catch(() => null);
        onFollowed?.(row?.id ?? null);
        return;
      }
      setError(e instanceof Error ? e.message : `${name} could not be followed. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="vs-follow-wrap">
      <button
        type="button"
        className={`vs-btn vs-follow${following ? " is-on" : " vs-btn-primary"}`}
        aria-pressed={following}
        aria-label={following ? `Following ${name}` : `Follow ${name}`}
        disabled={busy || following}
        onClick={() => void follow()}
      >
        {following ? "Following" : busy ? "Following…" : "Follow"}
      </button>
      {error && (
        <span className="vs-error-inline" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
