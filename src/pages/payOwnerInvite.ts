/** Quiet copy for a public pay link. A plain new account can follow free race entries and results. */

export const OWNER_INVITE_LINE = "Follow race entries and results free on Stayblz.";
export const OWNER_INVITE_LINK = "Join free";

/** Unpaid: one quiet line. Paying stays the only action. */
export function unpaidOwnerInvite(): string {
  return OWNER_INVITE_LINE;
}

/** Paid receipt: the same quiet line, with or without a horse on the bill. */
export function paidOwnerInvite(): string {
  return OWNER_INVITE_LINE;
}
