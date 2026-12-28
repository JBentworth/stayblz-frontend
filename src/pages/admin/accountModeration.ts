import { canUse } from "../../components/account/roles";
import type { User } from "../../types";

export type AccountRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  statusReason: string;
  createdAt: string;
  mfaEnabled: boolean | null;
};

/** Staff may act on a member. Superadmin accounts, the signed-in account, and (for admins) other admins stay locked. */
export function canModerateAccount(actor: User | null | undefined, account: AccountRow) {
  if (!actor || !canUse(actor, "admin")) return false;
  if (account.id === actor.id) return false;
  if (account.role === "superadmin") return false;
  if (account.role === "admin" && !canUse(actor, "superadmin")) return false;
  return true;
}

export function accountMatchesQuery(account: AccountRow, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const name = (account.name ?? "").toLowerCase();
  const email = (account.email ?? "").toLowerCase();
  return name.includes(needle) || email.includes(needle);
}
