import { Link } from "react-router-dom";
import { SHARE_JOIN_COPY, shareJoinHref, type ShareJoinKind } from "../share/shareJoin";
import "./share-join.css";

/** Quiet signed-out invitation. Does not block the shared content. */
export default function ShareJoinInvite({ kind }: { kind: ShareJoinKind }) {
  const copy = SHARE_JOIN_COPY[kind];
  return (
    <aside className="sj-invite" aria-label="Join Stayblz">
      <p>{copy.line}</p>
      <Link className="sj-invite-link" to={shareJoinHref(kind)}>
        {copy.action}
      </Link>
    </aside>
  );
}
