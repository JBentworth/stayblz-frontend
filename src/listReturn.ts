import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const KEY = "stayblz.listReturn";

export type ListReturn = {
  href: string;
  scrollY: number;
  mainScroll: number;
  anchorId: string;
};

function currentHref(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function readMainScroll(): number {
  const main = document.getElementById("workspace-content");
  return main instanceof HTMLElement ? main.scrollTop : 0;
}

/** Remember the list URL, scroll, and clicked card before opening a detail page. */
export function rememberListReturn(anchorId = "") {
  try {
    const payload: ListReturn = {
      href: currentHref(),
      scrollY: window.scrollY,
      mainScroll: readMainScroll(),
      anchorId,
    };
    sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* Storage blocked: Back still uses the address. */
  }
}

export function peekListReturn(): ListReturn | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ListReturn>;
    if (!parsed || typeof parsed.href !== "string") return null;
    return {
      href: parsed.href,
      scrollY: typeof parsed.scrollY === "number" && Number.isFinite(parsed.scrollY) ? parsed.scrollY : 0,
      mainScroll: typeof parsed.mainScroll === "number" && Number.isFinite(parsed.mainScroll) ? parsed.mainScroll : 0,
      anchorId: typeof parsed.anchorId === "string" ? parsed.anchorId : "",
    };
  } catch {
    return null;
  }
}

export function clearListReturn() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* Storage blocked. */
  }
}

function applyListReturn(saved: ListReturn) {
  window.scrollTo(0, saved.scrollY);
  const main = document.getElementById("workspace-content");
  if (main instanceof HTMLElement) main.scrollTop = saved.mainScroll;
  if (!saved.anchorId) return;
  const node = document.getElementById(saved.anchorId);
  if (!node) return;
  const landed = Math.max(window.scrollY, main instanceof HTMLElement ? main.scrollTop : 0);
  if (saved.scrollY > 40 && landed < 8) node.scrollIntoView({ block: "center" });
}

/**
 * After a list remounts, put the reader back where they left.
 * Layout still jumps to the top on path change, so this runs after paint and retries
 * until the restored cards have height.
 */
export function useRestoreListScroll(ready: boolean) {
  const location = useLocation();
  useEffect(() => {
    if (!ready) return;
    const href = `${location.pathname}${location.search}`;
    const saved = peekListReturn();
    if (!saved || saved.href !== href) return;
    let cancelled = false;
    const apply = () => {
      if (!cancelled) applyListReturn(saved);
    };
    apply();
    const started = Date.now();
    let frame = 0;
    const tick = () => {
      if (cancelled) return;
      apply();
      const landed = Math.max(window.scrollY, readMainScroll());
      const close = Math.abs(landed - Math.max(saved.scrollY, saved.mainScroll)) <= 24;
      if (close || Date.now() - started > 1000) {
        clearListReturn();
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [ready, location.pathname, location.search]);
}
