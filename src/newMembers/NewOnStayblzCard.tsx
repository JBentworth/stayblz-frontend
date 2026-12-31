import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { Avatar } from "../components/community/ui";
import { StayblzLoading } from "../components/StartupLoader";
import { loadNewMembers } from "./api";
import { NEW_MEMBERS_LIST_PATH, publicLine, type NewMember } from "./contract";
import "./new-members.css";

/** Small latest-joins card for Dashboard and the community feed. Hidden when the flag is off. */
export default function NewOnStayblzCard({ limit = 4 }: { limit?: number }) {
  const flags = useFeatures();
  const [members, setMembers] = useState<NewMember[] | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!flags.newMemberNotifications) return;
    const controller = new AbortController();
    setError("");
    void loadNewMembers(limit, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setMembers(rows);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setMembers((current) => current ?? []);
        setError(reason instanceof Error ? reason.message : "New members couldn't be loaded.");
      });
    return () => controller.abort();
  }, [flags.newMemberNotifications, limit, tick]);

  if (!flags.newMemberNotifications) return null;

  return (
    <section className="nm-card gx-glass" aria-labelledby="nm-card-title">
      <header className="nm-card-head">
        <div>
          <p className="nm-kicker">Community</p>
          <h2 id="nm-card-title">New on Stayblz</h2>
        </div>
        <Link className="nm-see-all" to={NEW_MEMBERS_LIST_PATH}>See all</Link>
      </header>
      {members === null && !error ? <StayblzLoading label="Loading new members…" /> : null}
      {error && (
        <div className="nm-empty" role="alert">
          <p>{error}{members?.length ? " Showing the last list loaded." : ""}</p>
          <button type="button" className="nm-btn" onClick={() => setTick((n) => n + 1)}>Try again</button>
        </div>
      )}
      {members && !members.length && !error ? (
        <p className="nm-empty" role="status">No new members to show yet.</p>
      ) : null}
      {members && members.length > 0 ? (
        <ul className="nm-card-list">
          {members.map((member) => {
            const line = publicLine(member);
            return (
              <li key={member.id}>
                <Link to={`/community/people/${member.id}`} className="nm-id">
                  <Avatar id={member.id} name={member.name} size={40} />
                  <span>
                    <strong>{member.name}</strong>
                    {line && <small>{line}</small>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
