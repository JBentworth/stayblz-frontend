import { api } from "../api";

export type WatchGroupSummary = {
  id: string;
  name: string;
  ownerId: string;
  role: string;
  horseCount: number;
  tagCount: number;
};

export type WatchEntry = {
  raceDate: string;
  track: string;
  raceNumber: number | null;
  claimingPrice: number | null;
  postTime: string | null;
  raceKind: string;
  horsePath: string;
  racePath: string | null;
  atOrBelowTarget: boolean;
  gotTag: boolean;
  priceDropped: boolean;
  highlights: string[];
};

export type WatchHorse = {
  id: string;
  horseKey: string;
  horseName: string;
  horsePath: string;
  addedBy: string;
  addedAt: string;
  targetClaimUsd: number | null;
  lastClaimingUsd: number | null;
  nextEntry: WatchEntry | null;
  saleHit: { saleName: string; saleDate: string | null; hip: string | null; path: string } | null;
  atOrBelowTarget: boolean;
};

export type WatchMember = { userId: string; name: string; role: string; joinedAt: string };

export type WatchInvite = {
  id: string;
  email: string | null;
  phone?: string | null;
  userId: string | null;
  name?: string;
  inviteUrl?: string;
  createdAt: string;
};

export type WatchGroup = {
  id: string;
  name: string;
  ownerId: string;
  role: string;
  inviteUrl: string | null;
  members: WatchMember[];
  pendingInvites?: WatchInvite[];
  horses: WatchHorse[];
  salesNote: string;
};

export type WatchComment = {
  id: string;
  parentId: string | null;
  authorName: string;
  body: string;
  createdAt: string;
};

export type WatchChat = { conversationId: string; title: string };

export type InviteBody = { query?: string; userId?: string; email?: string; phone?: string };

export const watchGroupsApi = {
  list: (signal?: AbortSignal) => api.get<{ groups: WatchGroupSummary[] }>("/api/watch-groups", { signal }),
  create: (name: string) => api.post<{ group: { id: string; name: string; inviteUrl: string } }>("/api/watch-groups", { name }),
  get: (id: string, sort = "priority", signal?: AbortSignal) =>
    api.get<{ group: WatchGroup }>(`/api/watch-groups/${encodeURIComponent(id)}?sort=${encodeURIComponent(sort)}`, { signal }),
  rename: (id: string, name: string) => api.patch<{ group: { id: string; name: string } }>(`/api/watch-groups/${encodeURIComponent(id)}`, { name }),
  remove: (id: string) => api.delete<{ ok: boolean }>(`/api/watch-groups/${encodeURIComponent(id)}`),
  invite: (id: string, body: InviteBody | string) =>
    api.post<{ invite: { inviteUrl: string; pendingSignup: boolean; sent?: { email?: boolean; sms?: boolean } } }>(
      `/api/watch-groups/${encodeURIComponent(id)}/invite`,
      typeof body === "string" ? { query: body } : body,
    ),
  revokeInvite: (id: string, inviteId: string) =>
    api.delete<{ ok: boolean }>(`/api/watch-groups/${encodeURIComponent(id)}/invites/${encodeURIComponent(inviteId)}`),
  chat: (id: string, signal?: AbortSignal) =>
    api.get<{ chat: WatchChat }>(`/api/watch-groups/${encodeURIComponent(id)}/chat`, { signal }),
  join: (token: string) => api.post<{ groupId: string; groupName: string }>(`/api/watch-groups/join/${encodeURIComponent(token)}`, {}),
  preview: (token: string, signal?: AbortSignal) =>
    api.get<{ valid: boolean; groupName?: string; invitedBy?: string }>(`/api/public/watch-groups/${encodeURIComponent(token)}`, { signal }),
  removeMember: (id: string, userId: string) => api.delete<{ ok: boolean }>(`/api/watch-groups/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`),
  addHorse: (id: string, body: Record<string, unknown>) => api.post<{ horse: WatchHorse }>(`/api/watch-groups/${encodeURIComponent(id)}/horses`, body),
  updateHorse: (id: string, horseId: string, targetClaimUsd: number | null) =>
    api.patch<{ horse: WatchHorse }>(`/api/watch-groups/${encodeURIComponent(id)}/horses/${encodeURIComponent(horseId)}`, { targetClaimUsd }),
  comments: (id: string, horseId: string, signal?: AbortSignal) =>
    api.get<{ comments: WatchComment[] }>(`/api/watch-groups/${encodeURIComponent(id)}/horses/${encodeURIComponent(horseId)}/comments`, { signal }),
  addComment: (id: string, horseId: string, body: string, parentId?: string | null) =>
    api.post<{ comment: WatchComment }>(`/api/watch-groups/${encodeURIComponent(id)}/horses/${encodeURIComponent(horseId)}/comments`, { body, parentId }),
  simulate: (id: string, horseId: string, body: Record<string, unknown>) =>
    api.post<{ nextEntry: WatchEntry }>(`/api/watch-groups/${encodeURIComponent(id)}/horses/${encodeURIComponent(horseId)}/simulate-entry`, body),
};

export function money(value: number | null | undefined) {
  if (value == null) return "—";
  return `$${value.toLocaleString("en-US")}`;
}

export function formatUsdInput(raw: string) {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  return `$${Number(digits).toLocaleString("en-US")}`;
}

export function parseUsdInput(raw: string) {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}
