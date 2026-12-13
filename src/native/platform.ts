/**
 * True only inside the Capacitor iOS or Android shell. The native app injects `window.Capacitor`
 * before this bundle runs. A normal browser has no bridge, so the web app never loads the plugins.
 */
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

export function nativePlatform(): "ios" | "android" {
  const cap = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  return cap?.getPlatform?.() === "android" ? "android" : "ios";
}
