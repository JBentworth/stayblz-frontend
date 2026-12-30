/**
 * New-member notification payloads.
 *
 * Documented shape this frontend builds against (backend FEATURE_NEW_MEMBER_NOTIFICATIONS):
 *
 * GET /api/features → { newMemberNotifications: true }
 *
 * GET /api/community/new-members  (backend PR #518)
 *   { members: [{ id, name, joinedAt, connect: { status, canConnect }, follow: { isFollowing, followsYou, canFollow }, actions }] }
 * Role or barn is not on that list. The page fills a public headline from the community person when it can.
 *
 * Alerts, kind "new_member_join":
 *   single: title "New member", body "<Name> just joined Stayblz", link /community/people/:id
 *   batch:  title "New members", body "N new members joined Stayblz", link /community/new-members
 *
 * Settings:
 *   category key "new_member_joins" with level all | bell | off
 */

export type FriendStatus = "none" | "outgoing" | "incoming" | "friends";

export type NewMember = {
  id: string;
  name: string;
  role: string | null;
  barn: string | null;
  headline: string | null;
  isFollowing: boolean;
  friendStatus: FriendStatus;
  joinedAt: string | null;
  canConnect: boolean;
  canFollow: boolean;
};

export const NEW_MEMBERS_CATEGORY = "new_member_joins";
export const NEW_MEMBERS_LIST_PATH = "/community/new-members";
export const NEW_MEMBER_KINDS = ["new_member_join"] as const;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const text = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const flag = (value: unknown) => value === true || value === "true" || value === "on" || value === 1;

export function friendStatusOf(value: unknown): FriendStatus {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "outgoing" || raw === "requested" || raw === "pending") return "outgoing";
  if (raw === "incoming") return "incoming";
  if (raw === "friends" || raw === "connected" || raw === "friend") return "friends";
  return "none";
}

export function publicLine(member: Pick<NewMember, "role" | "barn" | "headline">): string | null {
  const parts = [member.role, member.barn].filter((part): part is string => !!part);
  if (parts.length) return parts.join(" · ");
  return member.headline;
}

export function parseNewMember(value: unknown): NewMember | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = text(row.id) ?? text(row.userId) ?? text(row.personId) ?? text(row.actorId);
  const name = text(row.name) ?? text(row.displayName) ?? text(row.actorName);
  if (!id || !name) return null;
  const rolePublic = row.rolePublic !== false && row.publicRole !== false;
  const barnPublic = row.barnPublic !== false && row.publicBarn !== false;
  const role = rolePublic ? text(row.role) ?? text(row.racingRole) ?? text(row.communityRole) : null;
  const barn = barnPublic ? text(row.barn) ?? text(row.barnName) ?? text(row.organisation) ?? text(row.stableName) : null;
  const connect = asRecord(row.connect);
  const follow = asRecord(row.follow);
  const friendStatus = friendStatusOf(connect?.status ?? row.friendStatus ?? row.connectStatus ?? row.connection ?? row.status);
  const isFollowing = flag(follow?.isFollowing) || flag(row.isFollowing) || flag(row.following);
  return {
    id,
    name,
    role,
    barn,
    headline: text(row.headline),
    isFollowing,
    friendStatus,
    joinedAt: text(row.joinedAt) ?? text(row.createdAt),
    canConnect: connect ? connect.canConnect !== false : friendStatus === "none" || friendStatus === "incoming",
    canFollow: follow ? follow.canFollow !== false : !isFollowing,
  };
}

export function parseNewMemberList(body: unknown): NewMember[] {
  const raw = asRecord(body);
  const list = Array.isArray(body)
    ? body
    : Array.isArray(raw?.members)
      ? raw.members
      : Array.isArray(raw?.items)
        ? raw.items
        : Array.isArray(raw?.people)
          ? raw.people
          : Array.isArray(raw?.newMembers)
            ? raw.newMembers
            : [];
  const seen = new Set<string>();
  const members: NewMember[] = [];
  for (const item of list) {
    const member = parseNewMember(item);
    if (!member || seen.has(member.id)) continue;
    seen.add(member.id);
    members.push(member);
  }
  return members;
}

export function isNewMemberKind(kind: string | null | undefined) {
  return kind === "new_member_join";
}

export function isBatchNewMemberAlert(alert: {
  kind?: string | null;
  alertKind?: string | null;
  title?: string | null;
  body?: string | null;
  url?: string | null;
  link?: string | null;
  count?: number;
  members?: unknown;
  newMemberBatch?: boolean;
}) {
  if (alert.newMemberBatch) return true;
  const kind = alert.alertKind ?? alert.kind ?? "";
  const link = String(alert.url ?? alert.link ?? "");
  if (link.includes("/community/new-members") || link.endsWith("/community/new")) return true;
  if (Array.isArray(alert.members) && alert.members.length > 1) return true;
  if (typeof alert.count === "number" && alert.count > 1 && isNewMemberKind(kind)) return true;
  const words = `${alert.title ?? ""} ${alert.body ?? ""}`;
  return /\d+\s+new members joined/i.test(words);
}

export function isNewMemberAlert(alert: {
  kind?: string | null;
  alertKind?: string | null;
  title?: string | null;
  body?: string | null;
}) {
  const kind = alert.alertKind ?? alert.kind ?? "";
  if (kind === "member") return false;
  if (isNewMemberKind(kind)) return true;
  const title = String(alert.title ?? "");
  const body = String(alert.body ?? "");
  return /just joined Stayblz/i.test(title) || /just joined Stayblz/i.test(body) || /\d+\s+new members joined/i.test(`${title} ${body}`);
}

export function membersFromAlert(alert: {
  actorId?: string | null;
  actorName?: string | null;
  fromId?: string | null;
  fromName?: string | null;
  title?: string | null;
  body?: string | null;
  url?: string | null;
  link?: string | null;
  member?: unknown;
  members?: unknown;
  payload?: unknown;
  newMember?: NewMember | null;
  newMembers?: NewMember[];
}): NewMember[] {
  if (alert.newMembers?.length) return alert.newMembers;
  if (alert.newMember) return [alert.newMember];
  const payload = asRecord(alert.payload);
  const listed = parseNewMemberList(alert.members ?? payload?.members ?? payload?.newMembers ?? payload);
  if (listed.length) return listed;
  const one = parseNewMember(alert.member ?? payload?.member ?? payload);
  if (one) return [one];
  const link = text(alert.url) ?? text(alert.link) ?? "";
  const fromLink = /\/community\/people\/([^/?#]+)/.exec(link)?.[1] ?? null;
  const id = text(alert.actorId) ?? text(alert.fromId) ?? fromLink;
  const nameFromBody = String(alert.body ?? "").replace(/\s+just joined Stayblz\.?$/i, "").trim();
  const nameFromTitle = String(alert.title ?? "").replace(/\s+just joined Stayblz\.?$/i, "").trim();
  const name =
    text(alert.actorName) ??
    text(alert.fromName) ??
    (nameFromBody && nameFromBody !== alert.body ? nameFromBody : null) ??
    (nameFromTitle && nameFromTitle !== alert.title ? nameFromTitle : null);
  if (id && name) {
    return [{
      id,
      name,
      role: null,
      barn: null,
      headline: null,
      isFollowing: false,
      friendStatus: "none",
      joinedAt: null,
      canConnect: true,
      canFollow: true,
    }];
  }
  return [];
}

export function joinedTitle(name: string) {
  return `${name} just joined Stayblz`;
}

export function batchTitle(count: number) {
  return `${count} new members joined`;
}

export function connectLabel(status: FriendStatus) {
  if (status === "outgoing") return "Requested";
  if (status === "incoming") return "Accept";
  if (status === "friends") return "Connected";
  return "Connect";
}

export function followLabel(following: boolean) {
  return following ? "Following" : "Follow";
}

export function categoryLevelFor(inApp: boolean, push: boolean): "all" | "bell" | "off" {
  if (inApp && push) return "all";
  if (inApp) return "bell";
  return "off";
}

export function prefsFromLevel(level: string | undefined): { inApp: boolean; push: boolean } {
  if (level === "off") return { inApp: false, push: false };
  if (level === "bell") return { inApp: true, push: false };
  return { inApp: true, push: true };
}
