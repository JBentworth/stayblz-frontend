/** One shell prompt at a time. Dismissal of either note is remembered on this device. */

const DISMISS_KEY = "stayblz.shell.promptDismissedAt";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export function shellPromptDismissed(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    return Boolean(at) && now - at < DISMISS_MS;
  } catch {
    return false;
  }
}

export function rememberShellPromptDismissed(now = Date.now()): void {
  try {
    localStorage.setItem(DISMISS_KEY, String(now));
  } catch {
    /* The prompt still hides for this visit. */
  }
}

export function shellPromptOpen(): boolean {
  return typeof document !== "undefined" && document.body.dataset.shellPrompt === "1";
}

export function markShellPrompt(open: boolean): void {
  if (typeof document === "undefined") return;
  if (open) document.body.dataset.shellPrompt = "1";
  else delete document.body.dataset.shellPrompt;
  window.dispatchEvent(new Event("stayblz-shell-prompt"));
}
