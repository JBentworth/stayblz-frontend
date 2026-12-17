import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { followsApi } from "./follows";
import { useVirtualApis } from "../virtual/api";
import "./follow-prompt.css";

/** Frosted prompt from a "Want to follow?" notification or a shared horse link. */
export default function FollowPromptBanner({
  name,
  busy,
  onFollow,
  onDismiss,
}: {
  name: string;
  busy?: boolean;
  onFollow: () => void;
  onDismiss: () => void;
}) {
  return (
    <aside className="fp gx-glass" role="region" aria-label={`Want to follow ${name}?`}>
      <p>
        <span>Follow</span>
        <strong>Want to follow {name}?</strong>
      </p>
      <div className="fp-actions">
        <button type="button" className="fp-go" disabled={busy} onClick={onFollow}>
          {busy ? "Following…" : `Follow ${name}`}
        </button>
        <button type="button" className="fp-quiet" onClick={onDismiss}>Not now</button>
      </div>
    </aside>
  );
}

function useAsked() {
  const [params, setParams] = useSearchParams();
  const [dismissed, setDismissed] = useState(false);
  const asked = params.get("promptFollow") === "1" && !dismissed;
  const dismiss = () => {
    setDismissed(true);
    const next = new URLSearchParams(params);
    next.delete("promptFollow");
    setParams(next, { replace: true });
  };
  return { asked, dismiss };
}

/** Racing horse page: follow the published horse. Hidden once they already follow. */
export function RacingFollowPrompt({ id, name }: { id: string; name: string }) {
  const { asked, dismiss } = useAsked();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!asked || !id) return;
    const controller = new AbortController();
    followsApi
      .state(id, controller.signal)
      .then((row) => setFollowing(!!row.state.horse))
      .catch(() => setFollowing(false));
    return () => controller.abort();
  }, [asked, id]);

  if (!asked || following !== false) return null;
  return (
    <FollowPromptBanner
      name={name}
      busy={busy}
      onDismiss={dismiss}
      onFollow={() => {
        if (busy) return;
        setBusy(true);
        void followsApi
          .set("horse", id, true)
          .then(() => setFollowing(true))
          .catch(() => setBusy(false));
      }}
    />
  );
}

/** Community horse: follow means track it in the member's Virtual Stayblz. */
export function CommunityFollowPrompt({ id, name, mine }: { id: string; name: string; mine?: boolean }) {
  const { asked, dismiss } = useAsked();
  const apis = useVirtualApis();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!asked || !id || mine) return;
    const controller = new AbortController();
    apis.personal
      .state({ communityHorseId: id }, controller.signal)
      .then((row) => setFollowing(row.added))
      .catch(() => setFollowing(false));
    return () => controller.abort();
  }, [apis, asked, id, mine]);

  if (!asked || mine || following !== false) return null;
  return (
    <FollowPromptBanner
      name={name}
      busy={busy}
      onDismiss={dismiss}
      onFollow={() => {
        if (busy) return;
        setBusy(true);
        void apis.personal
          .add({ source: "community", communityHorseId: id })
          .then(() => setFollowing(true))
          .catch(() => setBusy(false));
      }}
    />
  );
}
