import { StatusBar, Style } from "@capacitor/status-bar";
import { appPathFromLink } from "./links";
import { isNativeApp } from "./platform";
import { setNativeRouter, syncNativePush } from "./push";

export { setNativeRouter };

const LIGHT = "#eef2f9";
const DARK = "#08170f";
let started = false;
let openPath: (path: string) => void = () => {};

export function bindNativeRouter(go: (path: string) => void): void {
  openPath = go;
  setNativeRouter(go);
}

async function styleStatusBar(): Promise<void> {
  const dark = document.documentElement.dataset.theme === "dark";
  await StatusBar.setOverlaysWebView({ overlay: true });
  await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
  await StatusBar.setBackgroundColor({ color: dark ? DARK : LIGHT });
}

/** Status bar, deep links, and a silent token refresh when permission was already granted. */
export async function startNativeRuntime(): Promise<void> {
  if (!isNativeApp() || started) return;
  started = true;
  document.documentElement.classList.add("is-native");
  try {
    await styleStatusBar();
    const observer = new MutationObserver(() => {
      void styleStatusBar();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const { App } = await import("@capacitor/app");
    await App.addListener("appUrlOpen", (event) => {
      const path = appPathFromLink(event.url);
      if (path) openPath(path);
    });
    await syncNativePush();
  } catch {
    started = false;
  }
}
