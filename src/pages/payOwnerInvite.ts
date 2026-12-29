/** Quiet copy for a public pay link. A plain new account is not linked to this barn. */

/** Unpaid: one quiet line. Paying stays the only action. */
export function unpaidOwnerInvite(): string {
  return "A free Stayblz account is optional.";
}

/** Paid receipt: still only a free account, with or without a horse on the bill. */
export function paidOwnerInvite(): string {
  return "You can create a free Stayblz account if you want one.";
}
