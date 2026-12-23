import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import Brand from "./Brand";
import { VERSION_LABEL, VERSION_TITLE } from "../version";
import "./public-glass.css";

export default function PublicFooter() {
  const { user } = useAuth();
  return (
    <footer className="pg-footer">
      <div className="pg-footer-inner">
        <Link to="/" className="pg-brand" aria-label="Stayblz overview">
          <Brand />
          <span className="pg-brand-name">STAYBLZ</span>
        </Link>
        <nav aria-label="Footer navigation">
          <div>
            <strong>Help</strong>
            <Link to="/faq">Questions &amp; answers</Link>
            <Link to="/status">Status &amp; speed</Link>
            <Link to="/updates">Updates &amp; news</Link>
          </div>
          <div>
            <strong>Legal</strong>
            <Link to="/terms">Terms of Use</Link>
            <Link to="/privacy">Privacy Notice</Link>
          </div>
          <div>
            <strong>Account</strong>
            <Link to={user ? "/dashboard" : "/login"}>{user ? "Your account" : "Log in"}</Link>
            {!user && <Link to="/signup">Create an account</Link>}
          </div>
        </nav>
        <p className="pg-footer-end">
          <span title={VERSION_TITLE}>
            © {new Date().getFullYear()} Stayblz · {VERSION_LABEL}
          </span>
          <a href="#top">Back to top</a>
        </p>
      </div>
    </footer>
  );
}
