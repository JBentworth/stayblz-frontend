import { Link } from "react-router-dom";
import "./share-recipient-footer.css";

/** Compact footer for private recipient pages. Marketing links stay off these reports. */
export default function ShareRecipientFooter() {
  return (
    <footer className="sr-footer">
      <nav aria-label="Stayblz">
        <Link to="/">Stayblz</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/support">Help</Link>
      </nav>
      <small>© {new Date().getFullYear()} Stayblz</small>
    </footer>
  );
}
