import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { API_BASE } from "../api";
import { Avatar } from "../components/messenger/icons";
import { useNotifications, type AppAlert } from "./NotificationsContext";
import NotificationSetup from "./NotificationSetup";
import BriefNotice from "../components/ui/BriefNotice";
import { maskSecrets } from "./maskSecrets";
import { useFeatures } from "../features/flags";
import { isNewMemberAlert } from "../newMembers/contract";
import NewMemberNotice from "../newMembers/NewMemberNotice";
import "./notifications.css";

const BellIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </svg>
);
const GearIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3.5v2.2M12 18.3v2.2M4.8 6.5l1.6 1.6M17.6 15.9l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.8 17.5l1.6-1.6M17.6 8.1l1.6-1.6" />
  </svg>
);
const ago = (at: number) => {
  const m = Math.floor((Date.now() - at) / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
};
const KIND_LABEL: Record<AppAlert["kind"], string> = {
  chat: "Stayblz Chat",
  call: "Stayblz Paddock",
  meeting: "Stayblz Paddock",
  racing: "Racing",
  billing: "Billing",
  alert: "Stayblz",
};

/** The face of who it's from, with a small badge for what happened (🎉, @, ↩…). */
function AlertFace({ alert, size }: { alert: AppAlert; size: "sm" | "md" }) {
  return (
    <span className="nt-face">
      <Avatar name={alert.fromName ?? alert.title} id={alert.group ? null : alert.fromId} group={alert.group} size={size} />
      {alert.badge && (
        <span className={`nt-face-badge${alert.alertKind === "reaction" ? " is-emoji" : ""}`} aria-hidden="true">
          {alert.badge}
        </span>
      )}
    </span>
  );
}

/** A photo message's picture; hidden quietly if it can't load. */
function AlertPicture({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img className="nt-pic" src={src.startsWith("/api/") ? API_BASE + src : src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

/** Cards in the corner while Stayblz is in front. Tap to open; they leave on their own (hover pauses). */
export function NotificationToasts() {
  const { toasts, dismiss, openAlert } = useNotifications();
  return (
    <div className="nt-stack gx-layer" aria-live="polite" aria-relevant="additions">
      {toasts.map((t) => (
        <ToastCard key={t.id} alert={t} onOpen={() => openAlert(t)} onClose={() => dismiss(t.id)} />
      ))}
    </div>
  );
}

function ToastCard({ alert, onOpen, onClose }: { alert: AppAlert; onOpen: () => void; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const flags = useFeatures();
  const memberAlert = flags.newMemberNotifications && isNewMemberAlert(alert);
  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => closeRef.current(), memberAlert ? 12000 : 7000);
    return () => window.clearTimeout(t);
  }, [paused, memberAlert]);
  return (
    <div
      className={`nt-toast is-${alert.kind}${alert.alertKind ? ` is-${alert.alertKind}` : ""}${memberAlert ? " is-member" : ""}`}
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {memberAlert ? (
        <NewMemberNotice alert={alert} onOpen={onOpen} />
      ) : (
        <button type="button" className="nt-toast-main" onClick={onOpen}>
          <AlertFace alert={alert} size="md" />
          <span className="nt-toast-text">
            <small className="nt-toast-kind">
              {alert.label ?? KIND_LABEL[alert.kind]} · now
            </small>
            <strong>{alert.title}</strong>
            <span>{maskSecrets(alert.body)}</span>
          </span>
          {alert.image && <AlertPicture src={alert.image} />}
        </button>
      )}
      <button type="button" className="nt-toast-close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
      <i className="nt-toast-timer" aria-hidden="true" />
    </div>
  );
}

/** Prefer a page slot (Care, Claim Game, horse profile, TV). Otherwise the shell slot keeps the note in the main column. The corner toast is only for pages outside the shell. */
function NotificationNote({ pathname, onClose, onSetup }: { pathname: string; onClose: () => void; onSetup: () => void }) {
  const { search } = useLocation();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const find = () => {
      const next = document.getElementById("page-note-slot") ?? document.getElementById("shell-note-slot");
      setSlot((current) => (current === next ? current : next));
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname, search]);
  const setup = <button type="button" className="page-note-setup" onClick={onSetup}>Set up</button>;
  if (!slot) {
    return (
      <BriefNotice seconds={0} title="Turn on notifications." icon={<BellIcon size={13} />} onClose={onClose}>
        Hear about messages, calls and your horses. {setup}
      </BriefNotice>
    );
  }
  return createPortal(
    <div className="page-note gx-glass" role="note" aria-label="Turn on notifications">
      <span className="brief-notice-icon" aria-hidden="true"><BellIcon size={13} /></span>
      <p><strong>Turn on notifications</strong> for messages, calls and horses.</p>
      {setup}
      <button type="button" className="page-note-close" aria-label="Dismiss" onClick={onClose}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>,
    slot,
  );
}

/**
 * When this device isn't set up yet (first time, a new phone, an iPhone in the browser), a small "Turn on
 * notifications" note waits in the corner a few seconds after you arrive — never a dialog that opens by itself
 * (user, 2026-12-09: pop-ups were too distracting), never during a call. "Set up" opens the guide; × waits a week.
 * The guide also opens from the bell, Notification settings and "Finish your profile".
 */
export function NotificationPrompt() {
  const { shouldPrompt, dismissPrompt, setupOpen, openSetup, closeSetup } = useNotifications();
  const { pathname } = useLocation();
  const [ready, setReady] = useState(false);
  // Opened from the note: "Not now" in the guide also quiets the note for a week.
  const [fromNote, setFromNote] = useState(false);
  const inCall = /^\/paddock\/[a-z]{4}-[a-z]{4}$/.test(pathname);
  const onAlertSettings = pathname === "/account/notifications" || pathname === "/settings/notifications" || pathname === "/notifications";
  const [pushPrompt, setPushPrompt] = useState(() => document.body.dataset.pushPrompt === "1");
  useEffect(() => {
    const sync = () => setPushPrompt(document.body.dataset.pushPrompt === "1");
    window.addEventListener("stayblz-push-prompt", sync);
    return () => window.removeEventListener("stayblz-push-prompt", sync);
  }, []);
  const quiet = inCall || onAlertSettings || pathname === "/welcome" || /^\/(team-)?messages\/./.test(pathname) || pushPrompt;
  useEffect(() => {
    if (!shouldPrompt || quiet || setupOpen) return;
    const t = window.setTimeout(() => setReady(true), 3500);
    return () => window.clearTimeout(t);
  }, [shouldPrompt, quiet, setupOpen]);
  return (
    <>
      {ready && shouldPrompt && !quiet && !setupOpen && (
        <NotificationNote
          pathname={pathname}
          onClose={dismissPrompt}
          onSetup={() => {
            setFromNote(true);
            openSetup();
          }}
        />
      )}
      {setupOpen && (
        <NotificationSetup
          auto={fromNote}
          onClose={(later) => {
            if (later) dismissPrompt();
            setFromNote(false);
            closeSetup();
          }}
        />
      )}
    </>
  );
}

/** Header bell: your Stayblz alerts (saved, on every device), a way to set up this device, and settings. */
export function NotificationBell() {
  const { settings, bell, bellUnread, openAlert, openSetup, markAllRead, counts, deviceReady, pushState } = useNotifications();
  const flags = useFeatures();
  const alertSettingsHref = "/account/notifications";
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const chats = counts.personal + counts.requests + counts.team;
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const off = !!settings && !settings.enabled;
  const deviceOff = !!settings?.enabled && !deviceReady && pushState !== "unsupported";
  const shown = bellUnread || 0;
  return (
    <div className="nt-bell-wrap">
      <button
        ref={button}
        type="button"
        className="gx-icon-btn"
        aria-label={`Notifications${shown ? ` (${shown} new)` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
        onClick={() => setOpen((v) => !v)}
      >
        <BellIcon />
        {shown > 0 ? (
          <span className="gx-dot-count" aria-hidden="true">
            {shown > 9 ? "9+" : shown}
          </span>
        ) : (
          (off || deviceOff) && <span className="nt-off-dot" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div ref={box} className="nt-panel" role="dialog" aria-label="Notifications">
          <div className="nt-panel-head">
            <strong>Notifications</strong>
            <span className="nt-panel-tools">
              {shown > 0 && (
                <button type="button" className="nt-text-btn" onClick={markAllRead}>
                  Mark all as read
                </button>
              )}
              <Link to="/care/invites">Invites</Link>
              {flags.uxPolish1222 && flags.alertSettings ? (
                <Link to={alertSettingsHref} className="nt-gear" aria-label="Notifications" title="Notifications" onClick={() => setOpen(false)}>
                  <GearIcon />
                </Link>
              ) : (
                <Link to="/account/notifications">Settings</Link>
              )}
            </span>
          </div>
          {(off || deviceOff) && (
            <div className="nt-panel-off">
              <p>
                {off
                  ? "Notifications are off, so you won't hear about messages, calls, your stables, account security or anything else."
                  : pushState === "needs-install"
                    ? "On iPhone, notifications need the Stayblz app on your Home Screen."
                    : "This device isn't set up for notifications yet."}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setOpen(false);
                  openSetup();
                }}
              >
                {off ? "Turn on" : "Set up this device"}
              </button>
            </div>
          )}
          {chats > 0 && (
            <Link className="nt-panel-row is-summary" to="/messages">
              <span className="nt-panel-icon" aria-hidden="true">
                💬
              </span>
              <span>
                <strong>
                  {chats} unread {chats === 1 ? "chat" : "chats"}
                </strong>
                <small>Open Stayblz Chat</small>
              </span>
            </Link>
          )}
          {bell.length ? (
            <ul className="nt-panel-list" aria-label="Recent notifications">
              {bell.map((a) => (
                <li key={a.id}>
                  {flags.newMemberNotifications && isNewMemberAlert(a) ? (
                    <div className={`nt-panel-row is-member${a.read ? "" : " is-unread"}`}>
                      <NewMemberNotice alert={a} compact onOpen={() => openAlert(a)} />
                      {!a.read && <i className="nt-unread-dot" aria-label="New" />}
                    </div>
                  ) : (
                    <button type="button" className={`nt-panel-row${a.read ? "" : " is-unread"}`} onClick={() => openAlert(a)}>
                      <AlertFace alert={a} size="sm" />
                      <span>
                        <strong>{a.title}</strong>
                        <small>{maskSecrets(a.body)}</small>
                      </span>
                      {a.image ? <AlertPicture src={a.image} /> : <em>{ago(a.at)}</em>}
                      {!a.read && <i className="nt-unread-dot" aria-label="New" />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            !chats && <p className="nt-panel-empty">You're all caught up. Messages, calls, your stables and horses, racing you follow, billing and account alerts show here.</p>
          )}
        </div>
      )}
    </div>
  );
}
