import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import type { AppContextChoice } from "../nav/appContext";
import { api } from "../api";
import { useFeatures } from "../features/flags";

type Box = { top: number; left: number; width: number; maxHeight: number };

/** One top switcher: Personal, each barn, and each partnership. */
export default function ContextSwitcher({
  choices,
  activeId,
  onSelect,
  casual,
}: {
  choices: AppContextChoice[];
  activeId: string;
  onSelect: (id: string) => void;
  casual: boolean;
}) {
  const active = choices.find((choice) => choice.id === activeId) ?? choices[0];
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [box, setBox] = useState<Box | null>(null);
  const invitesByEmail = useFeatures().invitesByEmail;
  const [pendingBarnInvites, setPendingBarnInvites] = useState(0);
  const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";

  useEffect(() => {
    if (!casual || !invitesByEmail) {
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
  }, [casual, invitesByEmail]);

  function place() {
    const el = button.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(320, Math.max(rect.width, 220));
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom - 12;
    const maxHeight = Math.max(88, Math.min(320, below));
    setBox({ top: rect.bottom + 6, left, width, maxHeight });
  }

  useLayoutEffect(() => {
    if (open) place();
  }, [open, choices.length, activeId]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (root.current?.contains(target) || menu.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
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

  if (casual) {
    return (
      <div className="gx-context gx-context-casual">
        <span className="gx-stable-kicker">Personal</span>
        <Link className="gx-stable-join" to="/stables">
          {pendingBarnInvites ? "Open your barn invite" : "Create or join a barn"}
        </Link>
      </div>
    );
  }

  const groups: { label: string; items: AppContextChoice[] }[] = [
    { label: "Personal", items: choices.filter((choice) => choice.kind === "personal") },
    { label: "Business", items: choices.filter((choice) => choice.kind === "business") },
    { label: "Partnerships", items: choices.filter((choice) => choice.kind === "partnership") },
  ].filter((group) => group.items.length);

  return (
    <div className="gx-context" ref={root}>
      <button
        ref={button}
        type="button"
        className="gx-stable-btn gx-context-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Current context, ${active?.label ?? "Personal"}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="gx-stable-kicker">{active?.kind === "partnership" ? "Partnership" : active?.kind === "business" ? "Business" : "Personal"}</span>
        <span className="gx-stable-name">{active?.label ?? "Personal"}</span>
      </button>
      {open && box
        ? createPortal(
            <ul
              ref={menu}
              id={listId}
              className="gx-stable-menu gx-layer gx-context-menu"
              data-theme={dark ? "dark" : "light"}
              role="listbox"
              aria-label="Personal, business, and partnerships"
              style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
            >
              {groups.map((group) => (
                <li key={group.label} className="gx-context-group">
                  <span className="gx-stable-kicker">{group.label}</span>
                  <ul>
                    {group.items.map((choice) => {
                      const selected = choice.id === activeId;
                      return (
                      <li key={choice.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onSelect(choice.id);
                            setOpen(false);
                          }}
                        >
                          <span className="gx-context-check" aria-hidden="true">{selected ? "✓" : ""}</span>
                          <span className="gx-context-label">{choice.label}</span>
                        </button>
                      </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
