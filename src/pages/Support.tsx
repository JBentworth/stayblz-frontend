import { Link } from "react-router-dom";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import "./landing.css";
import "./faq.css";
import "./legal.css";

/** Public support page. Draft copy for review. No street address or phone number. */
export default function Support() {
  return (
    <div className="landing gx-layer gx-public" id="top">
      <PublicHeader />
      <main className="faq-main legal-main">
        <div className="faq-intro">
          <div>
            <p className="draft-flag">DRAFT — for Jason to review. Not final.</p>
            <span className="ld-kicker">STAYBLZ / SUPPORT</span>
            <h1>Support</h1>
            <p>Stayblz LLC. Email <a href="mailto:jason@stayblz.com">jason@stayblz.com</a>.</p>
            <p>This page is a draft. It does not list a street address or a phone number.</p>
            <p>
              <Link to="/faq">Help &amp; FAQ</Link>
              {" · "}
              <Link to="/terms">Terms of Use</Link>
              {" · "}
              <Link to="/privacy">Privacy Notice</Link>
            </p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
