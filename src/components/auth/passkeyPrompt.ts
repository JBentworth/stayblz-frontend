export type PasskeyId = { id: string };

/** Per-device "Not now" lasts 30 days. */
export const PASSKEY_PROMPT_DISMISS_MS = 30 * 24 * 60 * 60 * 1000;
export const PASSKEY_DISMISS_KEY = "stayblz.passkey.setup.dismissedAt";
export const PASSKEY_DEVICE_KEY = "stayblz.passkey.deviceId";
export const PASSKEY_USED_KEY = "stayblz.passkey.justUsed";

export type PasskeyPromptInput = {
  passkeysOn: boolean;
  platformReady: boolean;
  dismissed: boolean;
  justUsedPasskey: boolean;
  passkeys: PasskeyId[];
  deviceId: string;
};

export function readStored(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private mode can refuse storage. The prompt can show again. */
  }
}

export function readSession(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function writeSession(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* Ignore a blocked session store. */
  }
}

export function promptDismissed(now = Date.now(), stored = readStored(PASSKEY_DISMISS_KEY)): boolean {
  const at = Number(stored);
  return Number.isFinite(at) && at > 0 && now - at < PASSKEY_PROMPT_DISMISS_MS;
}

export function rememberPasskeyDismissed(now = Date.now()) {
  writeStored(PASSKEY_DISMISS_KEY, String(now));
}

export function rememberThisDevicePasskey(id: string) {
  if (id) writeStored(PASSKEY_DEVICE_KEY, id);
}

export function markPasskeyJustUsed() {
  writeSession(PASSKEY_USED_KEY, "1");
}

export function passkeyJustUsed(): boolean {
  return readSession(PASSKEY_USED_KEY) === "1";
}

export function clearPasskeyJustUsed() {
  writeSession(PASSKEY_USED_KEY, "");
}

export function thisDeviceRegistered(passkeys: PasskeyId[], deviceId: string): boolean {
  return !!deviceId && passkeys.some((row) => row.id === deviceId);
}

/** Offer setup after email or Google sign-in when this device can use a passkey and does not have one yet. */
export function shouldOfferPasskeySetup(input: PasskeyPromptInput): boolean {
  if (!input.passkeysOn || !input.platformReady || input.dismissed || input.justUsedPasskey) return false;
  if (thisDeviceRegistered(input.passkeys, input.deviceId)) return false;
  return true;
}

function deviceKind(): "face" | "touch" | "device" {
  if (typeof navigator === "undefined") return "device";
  const ua = navigator.userAgent || "";
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return "face";
  if (/Macintosh|Mac OS X/.test(ua)) return "touch";
  return "device";
}

export function faceIdSetupTitle(): string {
  const kind = deviceKind();
  if (kind === "face") return "Sign in faster with Face ID";
  if (kind === "touch") return "Sign in faster with Touch ID";
  return "Sign in faster with this device";
}

export function faceIdTurnOnLabel(): string {
  const kind = deviceKind();
  if (kind === "face") return "Turn on Face ID";
  if (kind === "touch") return "Turn on Touch ID";
  return "Turn on this device";
}

export function faceIdReadyMessage(): string {
  const kind = deviceKind();
  if (kind === "face") return "Face ID is on. Next time, tap Sign in with Face ID.";
  if (kind === "touch") return "Touch ID is on. Next time, tap Sign in with Touch ID.";
  return "This device is on. Next time, tap Sign in with this device.";
}

export function faceIdMissingMessage(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent || "";
  if (/iPhone/.test(ua)) {
    return "Face ID isn't set up for Stayblz on this iPhone yet. Sign in with your email once and we'll help you turn it on.";
  }
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1)) {
    return "Face ID isn't set up for Stayblz on this iPad yet. Sign in with your email once and we'll help you turn it on.";
  }
  return "Device sign-in isn't set up for Stayblz on this device yet. Sign in with your email once and we'll help you turn it on.";
}

export function faceIdStandaloneUnsupportedMessage(): string {
  return "Face ID isn't available in this home-screen app on this device. Open Stayblz in Safari, or sign in with email.";
}

/** iPhone and iPad home-screen apps cannot finish a Google popup. */
export function iosHomeScreenApp(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!iOS) return false;
  const standaloneMedia = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  const standaloneNav = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneMedia || standaloneNav;
}

export function passkeySetupFixMessage(reason: unknown): string {
  if (reason instanceof DOMException && reason.name === "InvalidStateError") {
    return faceIdReadyMessage();
  }
  if (reason instanceof DOMException && (reason.name === "NotAllowedError" || reason.name === "AbortError")) {
    return "Face ID didn't finish. Tap Turn on Face ID again, or tap Not now and sign in with email.";
  }
  if (reason instanceof Error && reason.message) return reason.message;
  return "Face ID couldn't be turned on. Try again, or use Account settings after you sign in.";
}
