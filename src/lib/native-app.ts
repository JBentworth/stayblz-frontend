import { Capacitor } from "@capacitor/core";

/** User-agent token appended by the Capacitor iOS wrapper (`capacitor.config.ts`). */
export const STAYBLZ_IOS_UA = "StayblziOSApp";
/** User-agent token appended by the Capacitor Android wrapper (`capacitor.config.ts`). */
export const STAYBLZ_ANDROID_UA = "StayblzAndroidApp";

function nativePlatform(): string {
  try {
    return Capacitor.isNativePlatform() ? Capacitor.getPlatform() : "web";
  } catch {
    return "web";
  }
}

/**
 * True inside the native Stayblz iOS app. The `StayblziOSApp` user-agent token
 * is checked first so the live website can detect the wrapper when it is loaded
 * from https://stayblz-app.com; Capacitor is the fallback inside the native shell.
 */
export function isNativeIosApp(
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  if (typeof ua === "string" && ua.includes(STAYBLZ_IOS_UA)) return true;
  return nativePlatform() === "ios";
}

/**
 * True inside the native Stayblz Android app. The `StayblzAndroidApp` user-agent
 * token is checked first so the live website can detect the wrapper.
 */
export function isNativeAndroidApp(
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  if (typeof ua === "string" && ua.includes(STAYBLZ_ANDROID_UA)) return true;
  return nativePlatform() === "android";
}

/** True inside either native Stayblz store app. */
export function isNativeStayblzApp(
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return isNativeIosApp(ua) || isNativeAndroidApp(ua);
}
