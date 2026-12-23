import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { ApiError } from "../../api";
import { followSearchHorse, searchHorseFollowState, type EntryHit } from "./quickSearchSources";

/** One-tap follow for a search row. Signed-out visitors go to sign-up and return with the follow applied. */
export default function SearchFollowButton({ hit }: { hit: EntryHit }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [following, setFollowing] = useState<boolean | null>(user ? null : false);
  const [busy, setBusy] = useState(false);
  const followName = hit.followName || hit.name;

  useEffect(() => {
    if (!user) {
      setFollowing(false);
      return;
    }
    setFollowing(null);
    const controller = new AbortController();
    void searchHorseFollowState(followName, hit.code, controller.signal).then((added) => {
      if (!controller.signal.aborted) setFollowing(added);
    });
    return () => controller.abort();
  }, [user, followName, hit.code]);

  const pending = following === null;
  return (
    <button
      type="button"
      className={`gx-suggest-follow${following ? " is-following" : ""}${pending ? " is-pending" : ""}`}
      disabled={busy || pending || following === true}
      aria-busy={pending || busy}
      aria-pressed={following === true}
      aria-label={pending ? "Checking follow status" : undefined}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (following || busy || pending) return;
        if (!user) {
          const join = hit.to.includes("?") ? "&" : "?";
          const returnTo = `${hit.to}${join}promptFollow=1`;
          navigate(`/signup?returnTo=${encodeURIComponent(returnTo)}`, { state: { destination: returnTo, intent: `follow ${followName}` } });
          return;
        }
        setBusy(true);
        void followSearchHorse(followName, hit.code)
          .then(() => setFollowing(true))
          .catch((error: unknown) => {
            if (error instanceof ApiError && error.code === "already_added") setFollowing(true);
          })
          .finally(() => setBusy(false));
      }}
    >
      {pending ? <span className="gx-suggest-follow-pending" aria-hidden="true" /> : following ? "Following" : busy ? "Following…" : "Follow"}
    </button>
  );
}
