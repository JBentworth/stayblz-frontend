import { useCallback, useEffect, useRef } from "react";

/**
 * For full-screen viewers (photos, videos): the phone's Back button — and the back swipe in an installed app, which has
 * no browser buttons — closes the viewer instead of leaving the page. While open, the viewer owns one history entry;
 * the function returned here steps back over it, so the viewer's own close button, Escape and Back all behave the same.
 * Call the returned function from the close button and Escape; `onClose` runs once the viewer should go away.
 * (Same idea as the Stallions gallery viewer, components/stallions/Gallery.tsx.)
 */
export function useBackToClose(onClose: () => void, key = "stayblzViewer") {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const closed = () => onCloseRef.current();
    // Added once, even when the effect runs twice (React's development double run) or after a reload.
    if (!window.history.state?.[key]) window.history.pushState({ ...(window.history.state ?? {}), [key]: true }, "");
    window.addEventListener("popstate", closed);
    return () => window.removeEventListener("popstate", closed);
  }, [key]);
  return useCallback(() => {
    if (window.history.state?.[key]) window.history.back();
    else onCloseRef.current();
  }, [key]);
}
