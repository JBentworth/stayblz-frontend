import { api } from "../api";

export type GroupCard = {
  id: string;
  name: string;
  description: string;
  visibility: "public" | "private";
  region: string;
  track: string;
  discipline: string;
  interest: string;
  memberCount: number;
  lastActivityAt: string;
  conversationId: string | null;
  membership: { role: "owner" | "admin" | "member"; status: "active" | "pending" } | null;
  kind?: "group" | "association";
  verified?: boolean;
  about?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  duesAmountCents?: number | null;
  duesInterval?: "annual" | "monthly" | null;
  callCode?: string | null;
};

export type HubPayload = {
  mine: GroupCard[];
  discover: GroupCard[];
  activity: { groupId: string; groupName: string; authorName: string; text: string; at: string }[];
  people: { id: string; name: string; role: string; city: string }[];
  supply: { region: string; horses: number; raceReady: number }[];
  listings: unknown[];
  regions: string[];
  disciplines: string[];
  interests: string[];
};

export type GroupPage = {
  group: GroupCard;
  posts: { id: string; body: string; createdAt: string; authorId: string; authorName: string }[];
  announcements?: { id: string; body: string; createdAt: string; authorName: string; pinned: boolean }[];
  events: { id: string; title: string; startsAt: string; location: string; notes: string; callCode?: string | null }[];
  videoOn?: boolean;
  dues?: {
    amountCents: number | null;
    interval: "annual" | "monthly" | null;
    period: string;
    paid: boolean;
    paidAt?: string | null;
    status?: "paid" | "unpaid" | "overdue";
    dueOn?: string;
    paidCount?: number;
    memberCount?: number;
    outstandingCents?: number;
    onlinePay: boolean;
    onlinePayNote: string;
    members?: { id: string; name: string; paid: boolean; paidAt?: string | null; status?: "paid" | "unpaid" | "overdue"; amountCents?: number | null }[];
  } | null;
  polls: {
    id: string;
    question: string;
    closed: boolean;
    myOptionId: string | null;
    options: { id: string; label: string; votes: number }[];
  }[];
  members: { id: string; name: string; role: string; city: string }[];
  requests: { id: string; name: string }[];
};

export type HorseHubRow = {
  id: string;
  name: string;
  breed: string;
  listing: {
    region: string;
    track: string;
    condition: string;
    readiness: string;
    surface: string;
    distance: string;
    claiming_price?: string;
  } | null;
};

export type BrowseHorse = {
  id: string;
  name: string;
  breed: string;
  sex: string;
  sexBand: string;
  foaledYear: number | null;
  ageBand: string;
  stateBred: string;
  trainer: string;
  ownerId: string;
  ownerName: string;
  region: string;
  track: string;
  condition: string;
  readiness: string;
  surface: string;
  distance: string;
  claimingPrice: string;
  mine: boolean;
};

export type BrowsePayload = {
  horses: BrowseHorse[];
  regions: string[];
  conditions: string[];
  readiness: string[];
  ages: string[];
  sexes: string[];
};

export const horsemenApi = {
  hub: () => api.get<HubPayload>("/api/horsemen/hub"),
  groups: (query: Record<string, string>) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
    const suffix = params.toString() ? `?${params}` : "";
    return api.get<{ groups: GroupCard[] }>(`/api/horsemen/groups${suffix}`);
  },
  create: (body: Record<string, string>) => api.post<{ group: GroupCard }>("/api/horsemen/groups", body),
  group: (id: string) => api.get<GroupPage>(`/api/horsemen/groups/${encodeURIComponent(id)}`),
  join: (id: string) => api.post<{ membership: { status: string } }>(`/api/horsemen/groups/${encodeURIComponent(id)}/join`, {}),
  leave: (id: string) => api.post<{ left: boolean }>(`/api/horsemen/groups/${encodeURIComponent(id)}/leave`, {}),
  decide: (id: string, userId: string, accept: boolean) =>
    api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/requests/${encodeURIComponent(userId)}`, { accept }),
  setRole: (id: string, userId: string, role: string) =>
    api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}/role`, { role }),
  post: (id: string, body: string) => api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/posts`, { body }),
  event: (id: string, body: Record<string, string>) => api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/events`, body),
  poll: (id: string, question: string, options: string[]) =>
    api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/polls`, { question, options }),
  vote: (id: string, pollId: string, optionId: string) =>
    api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/polls/${encodeURIComponent(pollId)}/vote`, { optionId }),
  inventory: () =>
    api.get<{ horses: HorseHubRow[]; regions: string[]; conditions: string[]; readiness: string[] }>("/api/horsemen/inventory"),
  browse: (query: Record<string, string>) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
    const suffix = params.toString() ? `?${params}` : "";
    return api.get<BrowsePayload>(`/api/horsemen/inventory/browse${suffix}`);
  },
  saveListing: (body: Record<string, string>) => api.put("/api/horsemen/inventory", body),
  announce: (id: string, body: string) => api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/announcements`, { body }),
  saveDues: (id: string, amountCents: number, interval: string) =>
    api.put(`/api/horsemen/groups/${encodeURIComponent(id)}/dues`, { amountCents, interval }),
  markDues: (id: string, userId: string, paid: boolean) =>
    api.post(`/api/horsemen/groups/${encodeURIComponent(id)}/dues/${encodeURIComponent(userId)}`, { paid }),
  startCall: (id: string) => api.post<{ code: string; path: string }>(`/api/horsemen/groups/${encodeURIComponent(id)}/call`, {}),
};
