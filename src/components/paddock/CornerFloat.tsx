import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

type Corner = "tl" | "tr" | "bl" | "br";
const read = (key: string): Corner => {
  try {
    const saved = localStorage.getItem(key);
    return saved === "tl" || saved === "tr" || saved === "bl" ? saved : "br";
  } catch {
    return "br";
  }
};

/**
 * A small window you can drag; it settles in the nearest corner of its area (the stage, or the
 * whole window) and remembers it. Buttons inside still work normally; one marked `data-drag` can also be
 * dragged by (a tap still presses it), so a window that is mostly one big button can be moved on a phone.
 */
export default function CornerFloat({
  storageKey,
  scope,
  className,
  label,
  children,
}: {
  storageKey: string;
  scope: "parent" | "window";
  className: string;
  label?: string;
  children: ReactNode;
}) {
  const [corner, setCorner] = useState<Corner>(() => read(storageKey));
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, corner);
    } catch {
      /* A convenience. */
    }
  }, [corner, storageKey]);
  const bounds = () => {
    const parent = box.current?.parentElement;
    return scope === "window" || !parent ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : parent.getBoundingClientRect();
  };
  // The tap that ends a drag must not press the button under it.
  const dragged = useRef(false);
  function down(e: PointerEvent) {
    dragged.current = false;
    const control = (e.target as HTMLElement).closest("button, a, input, select");
    if (control && !control.hasAttribute("data-drag")) return;
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const b = bounds();
    start.current = { px: e.clientX, py: e.clientY, x: r.left - b.left, y: r.top - b.top, moved: false };
  }
  function move(e: PointerEvent) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    if (!s.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    // Taken over only once it moves: capturing on the first touch would swallow a plain tap.
    if (!s.moved) box.current?.setPointerCapture(e.pointerId);
    s.moved = dragged.current = true;
    setDrag({ x: s.x + dx, y: s.y + dy });
  }
  function up() {
    const el = box.current;
    if (start.current?.moved && drag && el) {
      const b = bounds();
      const cx = drag.x + el.offsetWidth / 2;
      const cy = drag.y + el.offsetHeight / 2;
      setCorner(`${cy < b.height / 2 ? "t" : "b"}${cx < b.width / 2 ? "l" : "r"}` as Corner);
    }
    start.current = null;
    setDrag(null);
  }
  return (
    <div
      ref={box}
      className={`${className} is-${corner}${drag ? " is-dragging" : ""}`}
      style={drag ? { left: drag.x, top: drag.y, right: "auto", bottom: "auto" } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      aria-label={label}
      role={label ? "region" : undefined}
    >
      {children}
    </div>
  );
}
