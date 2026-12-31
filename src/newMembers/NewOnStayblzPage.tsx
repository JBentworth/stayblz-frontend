import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import NewOnStayblzList from "./NewOnStayblzList";
import "./new-members.css";

/** /community/new-members — the New on Stayblz list. Hidden when the flag is off. */
export default function NewOnStayblzPage() {
  const flags = useFeatures();
  if (!flags.newMemberNotifications) {
    return (
      <div className="nm-page">
        <p role="status">This page isn't available.</p>
        <Link to="/community">Back to Community</Link>
      </div>
    );
  }
  return (
    <div className="nm-page">
      <header className="nm-page-head gx-glass">
        <p className="nm-kicker">Community</p>
        <h1>New on Stayblz</h1>
        <p>People who recently joined. Connect or follow from here.</p>
      </header>
      <section className="nm-page-card gx-glass">
        <NewOnStayblzList />
      </section>
    </div>
  );
}
