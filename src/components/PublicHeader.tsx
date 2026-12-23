import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useTheme } from "../theme";
import Brand from "./Brand";
import ThemeSwitch from "./ThemeSwitch";
import usePublicBars from "./usePublicBars";
import { allowedDestination } from "../authDestination";
import { attributionSearch } from "../share/links";
import "./public-glass.css";

/**
 * Header for public pages (help, status, legal, Updates, shared posts and horses): a plain bar with a hairline under
 * it. The logo still flips light/dark (a small Easter egg); the switch does it plainly.
 */
export default function PublicHeader({
  onAuth,
}: {
  onAuth?: (mode: "login" | "signup") => void;
  /** Kept for older callers: every public page now follows the theme and shows the switch. */
  themeButton?: boolean;
}) {
  const { user } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  usePublicBars("page");
  function openAccount(mode: "login" | "signup") {
    if (onAuth) onAuth(mode);
    else {
      const wanted = `${pathname}${search}`;
      const destination = /^\/p\/[A-Za-z0-9_-]{1,80}$/.test(pathname) && allowedDestination(wanted) ? wanted : undefined;
      navigate(
        { pathname: mode === "signup" ? "/signup" : "/login", search: attributionSearch(search) },
        { state: { destination, intent: destination ? "read a shared post" : undefined } },
      );
    }
  }
  const here = (path: string) => (pathname === path || pathname.startsWith(`${path}/`) ? "page" : undefined);
  return (
    <header className="pg-header">
      <div className="pg-header-inner">
        <button
          type="button"
          className="ld-brand-toggle pg-brand"
          aria-label={`Stayblz logo: switch to ${isDark ? "light" : "dark"} mode`}
          aria-pressed={isDark}
          onClick={toggleTheme}
          title={`Switch to ${isDark ? "light" : "dark"} mode`}
        >
          <Brand />
          <span className="pg-brand-name">STAYBLZ</span>
        </button>
        <nav className="pg-nav" aria-label="Public navigation">
          <Link className="pg-link pg-hide-sm" to="/updates" aria-current={here("/updates")}>
            Updates
          </Link>
          <Link className="pg-link pg-hide-sm" to="/status" aria-current={here("/status")}>
            Status
          </Link>
          <Link className="pg-link pg-hide-xs" to="/faq" aria-current={here("/faq")}>
            FAQ
          </Link>
          <ThemeSwitch className="pg-theme" />
          {user ? (
            <Link className="ld-button ld-button-gold pg-primary ld-header-continue" to="/dashboard" aria-label="Continue to dashboard">
              <span className="pg-hide-sm">Continue to dashboard</span>
              <span className="pg-only-sm">Dashboard</span>
            </Link>
          ) : (
            <>
              <button type="button" className="pg-link" onClick={() => openAccount("login")}>
                Log in
              </button>
              <button type="button" className="ld-button ld-button-gold pg-primary" onClick={() => openAccount("signup")}>
                Sign up
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
