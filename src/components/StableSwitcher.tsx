import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useFeatures } from "../features/flags";

type StableChoice = { id: string; name: string };
type Box = { top: number; left: number; width: number; maxHeight: number };

/**
 * The sidebar stable control. The menu is drawn on the document, not inside the
 * scrolling sidebar, so the list is not clipped and a tap reaches the stable.
 */
export default function StableSwitcher({
  stables,
  activeId,
  onSelect,
  onNavigate,
  ariaLabel,
  loadError,
  onRetry,
  loading,
}: {
  stables: StableChoice[];
  activeId: string;
  onSelect: (id: string) => void;
  onNavigate?: () => void;
  /** Overrides the button name when a second switcher is on the page. */
  ariaLabel?: string;
  /** Set when GET /api/workspaces failed. Never treat that as "no stable". */
  loadError?: string;
  onRetry?: () => void;
  /** True while the first stable list is still on its way. */
  loading?: boolean;
}) {
  const active = stables.find((stable) => stable.id === activeId) ?? null;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [box, setBox] = useState<Box | null>(null);
  const name = active?.name ?? "";
  const invitesByEmail = useFeatures().invitesByEmail;
  const [pendingBarnInvites, setPendingBarnInvites] = useState(0);

  useEffect(() => {
    if (!invitesByEmail || stables.length > 0) {
      setPendingBarnInvites(0);
      return;
    }
    const controller = new AbortController();
    api
      .get<{ invitations: unknown[] }>("/api/workspaces/my-invitations", { signal: controller.signal, background: true })
      .then((body) => {
        if (!controller.signal.aborted) setPendingBarnInvites(Array.isArray(body.invitations) ? body.invitations.length : 0);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPendingBarnInvites(0);
      });
    return () => controller.abort();
  }, [invitesByEmail, stables.length]);

  function place() {
    const el = button.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panel = el.closest(".gx-sidebar, .modal");
    const bounds = panel?.getBoundingClientRect() ?? rect;
    const width = Math.min(360, Math.max(rect.width, bounds.width - 20));
    const left = Math.min(Math.max(8, bounds.left + 10), Math.max(8, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const upward = below < 160 && above > below;
    const maxHeight = Math.max(88, Math.min(320, upward ? above : below));
    const top = upward ? Math.max(8, rect.top - 6 - maxHeight) : rect.bottom + 6;
    setBox({ top, left, width, maxHeight });
  }

  useLayoutEffect(() => {
    if (open) place();
  }, [open, stables.length, activeId]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (root.current?.contains(target) || menu.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  if (loadError && stables.length === 0) {
    return (
      <div className="gx-stable-switch" onClick={(event) => event.stopPropagation()}>
        <div className="gx-stable-full">
          <p className="gx-stable-only-name">Could not load your stable</p>
          <p className="gx-stable-only-note">{loadError}</p>
          {onRetry ? (
            <button type="button" className="gx-stable-join" onClick={onRetry}>
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (loading && stables.length === 0) {
    return (
      <div className="gx-stable-switch" onClick={(event) => event.stopPropagation()}>
        <div className="gx-stable-full">
          <p className="gx-stable-only-name">Loading your stable…</p>
          <p className="gx-stable-only-note">Stayblz is checking which stable you belong to.</p>
        </div>
      </div>
    );
  }

  if (stables.length < 2) {
    return (
      <div className="gx-stable-switch" onClick={(event) => event.stopPropagation()}>
        <div className="gx-stable-full">
          <p className="gx-stable-only-name">{name || "No stable yet"}</p>
          <p className="gx-stable-only-note">
            {stables.length === 0
              ? pendingBarnInvites
                ? pendingBarnInvites === 1
                  ? "You have a barn invite waiting."
                  : `You have ${pendingBarnInvites} barn invites waiting.`
                : "You are not in a stable yet."
              : "Only one stable so far."}
          </p>
          {loadError ? (
            <>
              <p className="gx-stable-only-note">{loadError}</p>
              {onRetry ? (
                <button type="button" className="gx-stable-join" onClick={onRetry}>
                  Try again
                </button>
              ) : null}
            </>
          ) : (
            <Link className="gx-stable-join" to="/stables" onClick={onNavigate}>Create or join a stable</Link>
          )}
        </div>
        <Link className="gx-stable-rail" to="/stables" title="Create or join a stable" aria-label="Create or join a stable" onClick={onNavigate}>
          +
        </Link>
      </div>
    );
  }

  const label = ariaLabel ?? `Current stable, ${name || "Choose a stable"}`;
  return (
    <div className="gx-stable-switch" ref={root} onClick={(event) => event.stopPropagation()}>
      <button
        ref={button}
        type="button"
        className="gx-stable-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="gx-stable-kicker">Stable</span>
        <span className="gx-stable-name">{name || "Choose a stable"}</span>
        <span className="gx-stable-mark" aria-hidden="true">{(name || "S").slice(0, 1)}</span>
      </button>
      {open && box
        ? createPortal(
            <ul
              ref={menu}
              id={listId}
              className="gx-stable-menu gx-glass"
              role="listbox"
              aria-label="Stables"
              style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
            >
              {stables.map((stable) => (
                <li key={stable.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={stable.id === activeId}
                    onClick={() => {
                      onSelect(stable.id);
                      setOpen(false);
                    }}
                  >
                    {stable.name}
                  </button>
                </li>
              ))}
            </ul>,
            button.current?.closest(".gx-drawer") ?? button.current?.closest(".gx-shell") ?? document.body,
          )
        : null}
    </div>
  );
}
