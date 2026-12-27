import { useEffect, useRef, useState, type ReactNode } from "react";
import { afterShellIdle } from "../../shellIdle";

/**
 * Holds below-the-fold dashboard widgets until they near the viewport, then loads them.
 * A short idle fallback still reveals the widget so section jumps and tests are not stuck.
 */
export default function WhenVisible({
  children,
  fallback = null,
  eager = false,
  rootMargin = "480px",
  idleMs = 700,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  eager?: boolean;
  rootMargin?: string;
  idleMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(eager);

  useEffect(() => {
    if (eager || show) return;
    const reveal = () => setShow(true);
    const node = ref.current;
    let observer: IntersectionObserver | undefined;
    if (node && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) reveal();
        },
        { rootMargin },
      );
      observer.observe(node);
    }
    const stopIdle = afterShellIdle(reveal, idleMs);
    return () => {
      observer?.disconnect();
      stopIdle();
    };
  }, [eager, idleMs, rootMargin, show]);

  return <div ref={ref}>{show ? children : fallback}</div>;
}
