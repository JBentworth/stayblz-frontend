import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useTheme } from "../theme";
import Brand from "./Brand";
import ThemeSwitch from "./ThemeSwitch";
import { VERSION_LABEL, VERSION_TITLE } from "../version";
import { allowedDestination } from "../authDestination";
import { attributionSearch } from "../share/links";
import "./public-glass.css";

/** The ambient glass background (soft orbs + faint grid) shared with the signed-in app. */
export function PublicAmbient() {
  return (
    <div className="gx-ambient pg-ambient" aria-hidden="true">
      <span className="gx-orb gx-orb-a" />
      <span className="gx-orb gx-orb-b" />
      <span className="gx-orb gx-orb-c" />
      <span className="gx-grid" />
    </div>
  );
}

/**
 * Header for public pages (home, FAQ, legal, Updates, confirm): a floating glass bar like the
 * signed-in app's. The logo still flips light/dark (a small Easter egg); the switch does it plainly.
 */
export default function PublicHeader({
  onAuth,
  compact = false,
}: {
  onAuth?: (mode: "login" | "signup") => void;
  /** Kept for older callers: every public page now follows the theme and shows the switch. */
  themeButton?: boolean;
  /** Pay links: logo, theme, and Log in only. No Updates, FAQ, or Sign up. */
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  function openAccount(mode: "login" | "signup") {
    if (onAuth) onAuth(mode);
    else {
      const wanted = `${pathname}${search}`;
      const payHere = compact && /^\/pay\/(?:[0-9a-f]{64}|[A-Za-z0-9_-]{22})$/.test(pathname) && allowedDestination(pathname);
      const destination = payHere
        ? pathname
        : /^\/p\/[A-Za-z0-9_-]{1,80}$/.test(pathname) && allowedDestination(wanted)
          ? wanted
          : undefined;
      const intent = payHere ? "pay this bill" : destination ? "read a shared post" : undefined;
      navigate(
        { pathname: mode === "signup" ? "/signup" : "/login", search: attributionSearch(search) },
        { state: { destination, intent } },
      );
    }
  }
  const here = (path: string) => (pathname === path || pathname.startsWith(`${path}/`) ? "page" : undefined);
  return (
    <>
      <PublicAmbient />
      <header className="ld-header pg-header">
        <div className="ld-header-inner gx-glass">
          <button
            type="button"
            className="ld-brand ld-brand-toggle gx-brand"
            aria-label={`Stayblz logo: switch to ${isDark ? "light" : "dark"} mode`}
            aria-pressed={isDark}
            onClick={toggleTheme}
            title={`Switch to ${isDark ? "light" : "dark"} mode`}
          >
            <span className="gx-brand-mark">
              <Brand />
            </span>
            <span className="ld-brand-spark" aria-hidden="true">
              ✦
            </span>
            <span className="gx-brand-text">
              STAYBLZ<small>THE RACING LEDGER</small>
            </span>
            <em className="gx-version" title={VERSION_TITLE}>
              {VERSION_LABEL}
            </em>
          </button>
          <nav className="ld-header-account pg-nav" aria-label="Public navigation">
            {compact ? null : (
              <>
                <Link className="pg-link pg-hide-sm" to="/updates" aria-current={here("/updates")}>
                  Updates
                </Link>
                <Link className="pg-link pg-hide-xs" to="/faq" aria-current={here("/faq")}>
                  FAQ
                </Link>
              </>
            )}
            <ThemeSwitch className="pg-theme" />
            {user ? (
              compact ? null : (
                <Link className="ld-button ld-button-gold pg-primary ld-header-continue" to="/dashboard" aria-label="Continue to dashboard">
                  <span className="pg-hide-sm">Continue to dashboard</span>
                  <span className="pg-only-sm">Dashboard</span>
                </Link>
              )
            ) : (
              <>
                <button type="button" className="pg-link" onClick={() => openAccount("login")}>
                  Log in
                </button>
                {compact ? null : (
                  <button type="button" className="ld-button ld-button-gold pg-primary" onClick={() => openAccount("signup")}>
                    Sign up
                  </button>
                )}
              </>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
