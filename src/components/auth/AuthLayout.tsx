import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Brand from "../Brand";
import ThemeSwitch from "../ThemeSwitch";
import usePublicBars from "../usePublicBars";
import { NameTagContext, SilksWall } from "../../design/Silks";
import { InstallButton } from "../../install/InstallGuide";
import { VERSION_LABEL, VERSION_TITLE } from "../../version";
import "../public-glass.css";
import "./auth.css";

/**
 * The frame for every account page: log in / sign up, email links (/auth/confirm), "This wasn't me", 2-step login and
 * "Finish your profile". The words are on the left; the colours room (jockeys' silks on their hooks) fills the right
 * side on wide screens and is one row at the top of phones. Pages that know a name hang it there with `useNameTag`.
 */
export default function AuthLayout({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [name, setName] = useState<string | null>(null);
  usePublicBars("panel");
  return (
    <div className={`gx-layer gx-public au-page ${className}`.trim()}>
      <a className="au-skip" href="#au-main">
        Skip to main content
      </a>
      <header className="au-top">
        <Link className="au-brand" to="/" aria-label="Stayblz home">
          <Brand />
          <span className="au-brand-name">STAYBLZ</span>
        </Link>
        <div className="au-top-actions">
          <InstallButton />
          <ThemeSwitch />
        </div>
      </header>
      <SilksWall className="au-visual" name={name} />
      <main className="au-main" id="au-main" tabIndex={-1}>
        <NameTagContext.Provider value={setName}>{children}</NameTagContext.Provider>
      </main>
      <footer className="au-foot">
        <nav aria-label="More from Stayblz">
          <Link to="/legal">Terms &amp; Privacy</Link>
          <Link to="/faq">Help</Link>
          <Link to="/status">Status</Link>
          <Link to="/updates">Updates</Link>
        </nav>
        <span title={VERSION_TITLE}>© Stayblz · {VERSION_LABEL}</span>
      </footer>
    </div>
  );
}
