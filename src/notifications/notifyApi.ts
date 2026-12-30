import { api } from "../api";

/** Your notification choices (backend routes/notifications.ts; rows in notification_settings). */
export interface NotificationSettings {
  enabled: boolean;
  chatMessages: boolean;
  chatRequests: boolean;
  /** "@You" in a group, and replies to your messages (even in muted chats). */
  chatMentions?: boolean;
  /** Reactions to your messages. */
  chatReactions?: boolean;
  /** Stayblz Paddock: incoming calls, meetings starting, invitations. */
  paddockCalls: boolean;
  previews: boolean;
  sound: boolean;
  /** First views of owner shares. Missing stays on. */
  ownerShareViews?: boolean;
  promptedAt: string | null;
  devices: number;
  /** New-member in-app alerts. Newer servers only. */
  newMembersInApp?: boolean;
  /** New-member push alerts. Newer servers only. */
  newMembersPush?: boolean;
}
/** "all" = device + bell, "bell" = bell only, "off" = nothing. */
export type AlertLevel = "all" | "bell" | "off";
/** A kind of thing Stayblz tells you about (backend registry notification_categories). */
export interface NotificationCategory {
  key: string;
  label: string;
  description: string;
  level: AlertLevel;
  default: AlertLevel;
  /** The lowest level you may pick ("all" = always on). */
  min: AlertLevel;
  /** Chat and calls: set with their own switches instead of a level. */
  ownSwitches: boolean;
}
export interface PushInfo {
  available: boolean;
  publicKey: string | null;
}
export type SettingsChange = Partial<
  Pick<NotificationSettings, "enabled" | "chatMessages" | "chatRequests" | "chatMentions" | "chatReactions" | "paddockCalls" | "previews" | "sound" | "newMembersInApp" | "newMembersPush" | "ownerShareViews">
> & {
  prompted?: boolean;
  categories?: Record<string, AlertLevel>;
};

export type ChatAlertKind =
  | "message"
  | "request"
  | "mention"
  | "reply"
  | "reaction"
  | "group_added"
  | "friend_request"
  | "friend_accepted"
  | "request_accepted"
  // Racing you follow (My racing → Following): a published entry, a scratch, an official result, a workout;
  // race_change: a horse linked to race data (Virtual Stayblz / your horse) has a new jockey/driver or trainer.
  | RacingAlertKind
  // Stayblz Billing: a new bill, a payment received, a failed charge, a payout (words written by the server).
  | "billing"
  // My horses: co-owner invites, an owner's edits, changes waiting for approval (words written by the server).
  | "horse"
  // Someone new just joined Stayblz (words written by the server). Older servers send this to admins only.
  | "member"
  | "new_member_join"
  // Everything else (backend lib/notify.ts): stables, Community, Stallions, Marketplace, account security, Paddock missed
  // calls and invitations, Stayblz news. Words, link and category come from the server, so new kinds need no app change.
  | "call"
  | "security"
  | "stable"
  | "community"
  | "stallion"
  | "marketplace"
  | "news"
  | (string & {});
export type RacingAlertKind = "race_entry" | "race_scratch" | "race_result" | "workout" | "race_change";
export const RACING_ALERT_KINDS: readonly string[] = ["race_entry", "race_scratch", "race_result", "workout", "race_change"];
export const isRacingAlert = (kind: string): kind is RacingAlertKind => RACING_ALERT_KINDS.includes(kind);
/** Stayblz Chat's own kinds: worded by the app from the message. Every other kind is worded by the server. */
export const CHAT_ALERT_KINDS: readonly string[] = [
  "message",
  "request",
  "mention",
  "reply",
  "reaction",
  "group_added",
  "friend_request",
  "friend_accepted",
  "request_accepted",
];
/** Alerts whose title and words come from the server (racing, billing, stables, security…), with a link to open. */
export const isServerWordedAlert = (kind: string) => !CHAT_ALERT_KINDS.includes(kind);

/** One saved Stayblz Chat alert (backend chat_alerts; the bell list and on-screen alerts). */
export interface ChatAlert {
  id: string;
  kind: ChatAlertKind;
  chatKind: "personal" | "team" | null;
  chatId: string | null;
  messageId: string | null;
  stableId: string | null;
  actorId: string | null;
  actorName: string;
  title: string | null;
  group: boolean;
  body: string;
  emoji: string | null;
  attachment: { type?: string; name?: string; width?: number; height?: number; duration?: number } | null;
  count: number;
  /** Racing alerts: where tapping goes (always a path on this site). */
  link?: string | null;
  /** Which setting it follows (chat, calls, security, stables, community…); newer servers only. */
  category?: string;
  at: string;
  read: boolean;
  /** New-member alerts: one person, or the people in a batched "3 new members joined" alert. */
  member?: unknown;
  members?: unknown;
  payload?: unknown;
}

/** One new message from the menu poll (older backends; newer ones send `alerts`). */
export interface IncomingChat {
  chatId: string;
  kind: "personal" | "team";
  stableId: string | null;
  stableName: string | null;
  group: boolean;
  title: string | null;
  from: string;
  fromId: string | null;
  body: string;
  at: string;
  request: boolean;
}
export interface UnreadAnswer {
  personal: number;
  requests: number;
  team: number;
  incoming?: IncomingChat[];
  alerts?: ChatAlert[];
  alertsUnread?: number | null;
  now?: string;
  /** Your live version (newer servers): send it back as `uv` with `wait` to long-poll. */
  uv?: number;
}

export const notifyApi = {
  settings: (signal?: AbortSignal) =>
    api.get<{ settings: NotificationSettings; categories?: NotificationCategory[]; push: PushInfo }>("/api/notifications/settings", { signal, background: true }),
  save: (changes: SettingsChange) =>
    api.post<{ settings: NotificationSettings; categories?: NotificationCategory[]; push: PushInfo }>("/api/notifications/settings", changes),
  subscribe: (subscription: PushSubscriptionJSON) => api.post<{ ok: true; devices: number }>("/api/notifications/push/subscribe", subscription),
  unsubscribe: (endpoint: string) => api.post<{ ok: true }>("/api/notifications/push/unsubscribe", { endpoint }),
  test: () => api.post<{ available: boolean; sent: number; devices: number }>("/api/notifications/push/test", {}),
  alerts: (signal?: AbortSignal) => api.get<{ items: ChatAlert[]; unread: number }>("/api/notifications/alerts?racing=1&all=1", { signal, background: true }),
  markRead: (ids: string[] | "all") =>
    api.post<{ unread: number }>("/api/notifications/alerts/read", ids === "all" ? { all: true } : { ids }),
};
