/**
 * Restore window scroll position after returning from an in-page drill-down (meeting or results track).
 * Retries briefly across animation frames so layout settles and async browser popstate scroll restoration
 * cannot overwrite the saved spot, and yields immediately if the user starts scrolling manually.
 */
export function restoreWindowScroll(targetY: number): () => void {
  let cancelled = false;
  let frame = 0;
  let stableFrames = 0;
  const started = Date.now();
  const stop = () => {
    cancelled = true;
    window.cancelAnimationFrame(frame);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("pointerdown", stop);
  };
  window.addEventListener("wheel", stop, { passive: true, once: true });
  window.addEventListener("touchstart", stop, { passive: true, once: true });
  window.addEventListener("pointerdown", stop, { passive: true, once: true });
  const tick = () => {
    if (cancelled) return;
    const close = Math.abs(window.scrollY - targetY) <= 4;
    if (!close) {
      window.scrollTo(0, targetY);
      stableFrames = 0;
    } else {
      stableFrames += 1;
    }
    if ((stableFrames >= 4 && Date.now() - started >= 120) || Date.now() - started > 500) {
      stop();
      return;
    }
    frame = window.requestAnimationFrame(tick);
  };
  window.scrollTo(0, targetY);
  frame = window.requestAnimationFrame(tick);
  return stop;
}
