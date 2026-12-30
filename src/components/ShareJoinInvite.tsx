import { Link } from "react-router-dom";
import { shareJoinCopy, shareJoinHref, type ShareJoinKind } from "../share/shareJoin";
import "./share-join.css";

/** Signed-out invitation below a shared report. Does not block the content. */
export default function ShareJoinInvite({
  kind,
  barnName,
  horseName,
}: {
  kind: ShareJoinKind;
  barnName?: string | null;
  horseName?: string | null;
}) {
  const copy = shareJoinCopy(kind, barnName, horseName);
  return (
    <aside className="sj-invite gx-glass" aria-label="Join Stayblz">
      <p className="sj-kicker">{copy.kicker}</p>
      <h2>{copy.title}</h2>
      <p className="sj-line">{copy.line}</p>
      <Link className="sj-invite-btn" to={shareJoinHref(kind)}>
        {copy.action}
      </Link>
    </aside>
  );
}
