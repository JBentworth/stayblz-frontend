import { Preferences } from "@capacitor/preferences";
import { setToken } from "../api";

const KEY = "stayblz.nativeToken";

/** Read the Bearer token into memory before the first request. Cookies stay the web session. */
export async function hydrateNativeSession(): Promise<void> {
  const stored = await Preferences.get({ key: KEY });
  if (stored.value) setToken(stored.value);
}

export async function persistNativeSession(token: string | null): Promise<void> {
  if (token) await Preferences.set({ key: KEY, value: token });
  else await Preferences.remove({ key: KEY });
}
