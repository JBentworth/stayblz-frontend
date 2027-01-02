export const TV_PAIR_LIST_POLL_MS = 3000;

/** The Pair a TV dialog polls only while it is open. */
export function pairTvListShouldPoll(dialogOpen: boolean): boolean {
  return dialogOpen;
}
