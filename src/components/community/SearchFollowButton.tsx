import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { ApiError } from "../../api";
import { followSearchHorse, searchHorseFollowState, type EntryHit } from "./quickSearchSources";

/** One-tap follow for a search row. Signed-out visitors go to sign-up and return with the follow applied. */
export default function SearchFollowButton({ hit }: { hit: EntryHit }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const followName = hit.followName || hit.name;

  useEffect(() => {
    if (!user) {
      setFollowing(false);
      return;
    }
    const controller = new AbortController();
    void searchHorseFollowState(followName, hit.code, controller.signal).then((added) => {
      if (!controller.signal.aborted) setFollowing(added);
    });
    return () => controller.abort();
  }, [user, followName, hit.code]);

  return (
    <button
      type="button"
      className={`gx-suggest-follow${following ? " is-following" : ""}`}
      disabled={busy || following}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (following || busy) return;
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
      {following ? "Following" : busy ? "Following…" : "Follow"}
    </button>
  );
}
