import { Link } from "react-router-dom";
import { Avatar } from "../components/community/ui";
import type { AppAlert } from "../notifications/NotificationsContext";
import { batchTitle, isBatchNewMemberAlert, joinedTitle, membersFromAlert } from "./contract";
import NewMemberActions from "./NewMemberActions";
import { openNewMembersList } from "./NewOnStayblzHost";
import "./new-members.css";

/** Bell row or toast body for a new-member alert. */
export default function NewMemberNotice({
  alert,
  compact = false,
  onOpen,
}: {
  alert: AppAlert;
  compact?: boolean;
  onOpen: () => void;
}) {
  const members = membersFromAlert(alert);
  const batch = isBatchNewMemberAlert(alert) || members.length > 1;
  const person = members[0];
  const title = batch ? alert.title || batchTitle(alert.newMembers?.length || members.length || 2) : person ? joinedTitle(person.name) : alert.title;

  if (batch) {
    return (
      <div className={`nm-notice${compact ? " is-compact" : ""}`}>
        <button type="button" className="nm-notice-main" onClick={() => { onOpen(); openNewMembersList(members.length ? members : undefined); }}>
          <span className="nm-faces" aria-hidden="true">
            {(members.length ? members : [{ id: "batch", name: "New" }]).slice(0, 3).map((member) => (
              <Avatar key={member.id} id={member.id} name={member.name} size={compact ? 32 : 36} />
            ))}
          </span>
          <span>
            <strong>{title}</strong>
            <small>See who joined and connect or follow.</small>
          </span>
        </button>
      </div>
    );
  }

  if (!person) {
    return (
      <button type="button" className="nm-notice-main" onClick={onOpen}>
        <strong>{alert.title}</strong>
      </button>
    );
  }

  return (
    <div className={`nm-notice${compact ? " is-compact" : ""}`}>
      <Link to={`/community/people/${person.id}`} className="nm-notice-main" onClick={onOpen}>
        <Avatar id={person.id} name={person.name} size={compact ? 36 : 40} />
        <span>
          <strong>{title}</strong>
          <small>Connect or follow to keep up.</small>
        </span>
      </Link>
      <NewMemberActions member={person} compact />
    </div>
  );
}
