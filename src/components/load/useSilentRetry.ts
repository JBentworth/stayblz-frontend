import { useEffect, useRef } from "react";

/** Retries a failed dashboard load in the background. Delays grow: 2s, 4s, 8s, up to 30s. */
export function useSilentRetry(active: boolean, retry: () => void) {
  const attempt = useRef(0);
  const retryRef = useRef(retry);
  retryRef.current = retry;

  useEffect(() => {
    if (!active) {
      attempt.current = 0;
      return;
    }
    const delay = Math.min(30_000, 2000 * 2 ** Math.min(attempt.current, 4));
    attempt.current += 1;
    const timer = window.setTimeout(() => retryRef.current(), delay);
    return () => window.clearTimeout(timer);
  }, [active]);
}
