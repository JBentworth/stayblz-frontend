import { useEffect, useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
const KEY = "stayblz.theme";

const listeners = new Set<() => void>();
function read(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}
/** The signed-in header (design/frame.css: --gx-surface), which sits right under the status bar. */
const APP_BARS: Record<Theme, string> = { dark: "#141d1a", light: "#ffffff" };
let bars = APP_BARS;
/** The phone's status bar / browser bar follows the app's background. */
function paintBars(theme: Theme) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bars[theme]);
}
/** A page with its own background colour (components/usePublicBars.ts); null = the app's again. */
export function setBarColours(colours: Record<Theme, string> | null) {
  bars = colours ?? APP_BARS;
  paintBars(read());
}
function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  paintBars(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* Theme still works with storage disabled. */
  }
  listeners.forEach((notify) => notify());
}
window.addEventListener("storage", (event) => {
  if (
    event.key === KEY &&
    (event.newValue === "dark" || event.newValue === "light")
  )
    apply(event.newValue);
});
export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore<Theme>(
    (callback) => {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    read,
    () => "light",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    paintBars(theme);
  }, [theme]);
  return [theme, () => apply(read() === "dark" ? "light" : "dark")];
}
