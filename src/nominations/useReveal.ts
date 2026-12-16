import { useEffect, type RefObject } from "react";

/**
 * A short rise when a block comes into view. The block is painted at full opacity either way:
 * no observer, reduced motion, or a reveal that never fires all leave it visible.
 */
export function useReveal(rootRef: RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !ready) return;
    const nodes = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
    if (!nodes.length) return;
    const show = (node: HTMLElement) => node.classList.add("is-shown");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof IntersectionObserver !== "function") {
      nodes.forEach(show);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          show(entry.target as HTMLElement);
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "40% 0px", threshold: 0 },
    );
    const fallback = window.setTimeout(() => nodes.forEach(show), 600);
    nodes.forEach((node) => observer.observe(node));
    return () => {
      window.clearTimeout(fallback);
      observer.disconnect();
    };
  }, [ready, rootRef]);
}
