import { api, getToken } from "../api";
import { loadFeatures } from "../features/flags";
import { appPathFromLink } from "./links";
import { isNativeApp, nativePlatform } from "./platform";

const ASKED = "stayblz.nativePushAsked";
let listening = false;
let openPath: (path: string) => void = () => {};

export function setNativeRouter(go: (path: string) => void): void {
  openPath = go;
}

function linkFrom(data: unknown, androidLink?: string): string | null {
  if (typeof androidLink === "string" && androidLink) {
    const path = appPathFromLink(androidLink);
    if (path) return path;
  }
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  for (const key of ["url", "path", "link"]) {
    const value = record[key];
    if (typeof value === "string") {
      const path = appPathFromLink(value);
      if (path) return path;
    }
  }
  return null;
}

async function ensureListeners(): Promise<void> {
  if (listening) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.addListener("registration", (token) => {
    void api
      .post("/api/push/native-token", { token: token.value, platform: nativePlatform() })
      .catch(() => {});
  });
  await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const path = linkFrom(action.notification?.data, action.notification?.link);
    if (path) openPath(path);
  });
  listening = true;
}

/**
 * Refresh a token the member already allowed. Never shows the permission dialog.
 * Called on native startup and again after sign-in.
 */
export async function syncNativePush(): Promise<void> {
  if (!isNativeApp() || !getToken()) return;
  const flags = await loadFeatures();
  if (!flags.nativePush) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await ensureListeners();
  const current = await PushNotifications.checkPermissions();
  if (current.receive === "granted") await PushNotifications.register();
}

/**
 * Ask once, after a horse follow or the first visit to Notifications.
 * A missing FEATURE_NATIVE_PUSH stays off. A browser visit does nothing.
 */
export async function askNativePush(): Promise<void> {
  if (!isNativeApp()) return;
  const flags = await loadFeatures();
  if (!flags.nativePush) return;
  const { Preferences } = await import("@capacitor/preferences");
  const seen = await Preferences.get({ key: ASKED });
  if (seen.value === "1") {
    await syncNativePush();
    return;
  }
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await ensureListeners();
  const current = await PushNotifications.checkPermissions();
  let receive = current.receive;
  if (receive !== "granted" && receive !== "denied") {
    const next = await PushNotifications.requestPermissions();
    receive = next.receive;
  }
  await Preferences.set({ key: ASKED, value: "1" });
  if (receive === "granted") await PushNotifications.register();
}
