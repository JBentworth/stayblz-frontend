import assert from "node:assert/strict";
import test from "node:test";
import { claimUnreadPoll, releaseUnreadPoll, setUnreadPollAbort, unreadPollIsOwner } from "../src/notifications/unreadPoll.ts";

test("a later unread poll owner aborts the previous controller", () => {
  const first = claimUnreadPoll();
  const firstAbort = new AbortController();
  setUnreadPollAbort(first, firstAbort);
  const second = claimUnreadPoll();
  assert.equal(unreadPollIsOwner(first), false);
  assert.equal(unreadPollIsOwner(second), true);
  assert.equal(firstAbort.signal.aborted, true);
  const secondAbort = new AbortController();
  setUnreadPollAbort(second, secondAbort);
  releaseUnreadPoll(first);
  assert.equal(secondAbort.signal.aborted, false);
  releaseUnreadPoll(second);
  assert.equal(secondAbort.signal.aborted, true);
  assert.equal(unreadPollIsOwner(second), false);
});
