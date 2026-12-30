import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../components/community/ui";
import { StayblzLoading } from "../components/StartupLoader";
import { loadNewMembers } from "./api";
import { publicLine, type NewMember } from "./contract";
import NewMemberActions from "./NewMemberActions";
import "./new-members.css";

/** People who recently joined, each with avatar, public role or barn, and Connect / Follow. */
export default function NewOnStayblzList({
  members: given,
  limit = 20,
  emptyText = "No new members to show yet.",
}: {
  members?: NewMember[] | null;
  limit?: number;
  emptyText?: string;
}) {
  const [members, setMembers] = useState<NewMember[] | null>(given ?? null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (given) {
      setMembers(given);
      return;
    }
    const controller = new AbortController();
    setMembers(null);
    setError("");
    void loadNewMembers(limit, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setMembers(rows);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setMembers([]);
        setError(reason instanceof Error ? reason.message : "New members couldn't be loaded.");
      });
    return () => controller.abort();
  }, [given, limit, tick]);

  if (members === null) return <StayblzLoading label="Loading new members…" />;
  if (error) {
    return (
      <div className="nm-empty" role="alert">
        <p>{error}</p>
        <button type="button" className="nm-btn" onClick={() => setTick((n) => n + 1)}>Try again</button>
      </div>
    );
  }
  if (!members.length) {
    return (
      <div className="nm-empty" role="status">
        <p>{emptyText}</p>
      </div>
    );
  }
  return (
    <ul className="nm-list">
      {members.map((member) => {
        const line = publicLine(member);
        return (
          <li key={member.id} className="nm-row">
            <Link to={`/community/people/${member.id}`} className="nm-id">
              <Avatar id={member.id} name={member.name} size={44} />
              <span>
                <strong>{member.name}</strong>
                {line && <small>{line}</small>}
              </span>
            </Link>
            <NewMemberActions
              member={member}
              compact
              onChange={(next) => setMembers((rows) => (rows ?? []).map((row) => (row.id === next.id ? next : row)))}
            />
          </li>
        );
      })}
    </ul>
  );
}
