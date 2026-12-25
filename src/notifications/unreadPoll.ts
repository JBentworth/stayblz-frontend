/** One unread long-poll owner per tab. A later NotificationsProvider takes over and aborts the previous poll. */
let owner = 0;
let abort: AbortController | null = null;

export function claimUnreadPoll(): number {
  owner += 1;
  abort?.abort();
  abort = null;
  return owner;
}

export function unreadPollIsOwner(id: number): boolean {
  return id === owner;
}

export function setUnreadPollAbort(id: number, controller: AbortController | null): void {
  if (id !== owner) {
    controller?.abort();
    return;
  }
  if (abort && abort !== controller) abort.abort();
  abort = controller;
}

export function releaseUnreadPoll(id: number): void {
  if (id !== owner) return;
  abort?.abort();
  abort = null;
  owner += 1;
}
