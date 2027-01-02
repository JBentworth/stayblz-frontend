type ScreenWakeLock = {
  request: (type: "screen") => Promise<WakeLockSentinel>;
};

/** Ask the browser to keep the kiosk screen awake. Unsupported TVs return null. */
export async function requestScreenWakeLock(
  wakeLock: ScreenWakeLock | undefined = typeof navigator === "undefined" ? undefined : navigator.wakeLock,
): Promise<WakeLockSentinel | null> {
  try {
    if (!wakeLock?.request) return null;
    return await wakeLock.request("screen");
  } catch {
    return null;
  }
}

export function wakeLockIsHeld(sentinel: WakeLockSentinel | null | undefined): boolean {
  return Boolean(sentinel && sentinel.released !== true);
}
