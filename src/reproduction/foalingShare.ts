export type ShareLookupMember = {
  kind: "member";
  id: string;
  clientUserId: string;
  displayName: string;
  email: string;
  avatar: string | null;
};

export type ShareLookupBillingClient = {
  kind: "billing_client";
  id: string;
  billingClientId: string;
  displayName: string;
  name: string;
  email: string;
};

export type ShareLookupResult = ShareLookupMember | ShareLookupBillingClient;

export type ClientFoalingShareMare = {
  id: string;
  mareId: string;
  memberHorseId: string;
  horseName: string;
  stallionName: string;
  dueDate: string;
};

export type ClientFoalingShare = {
  id: string;
  clientUserId: string | null;
  billingClientId: string | null;
  clientName: string;
  clientEmail: string;
  shareToken: string;
  sharePath: string;
  active: boolean;
  includePhotoCheckins: boolean;
  includeShotReminders: boolean;
  includeCameraSnapshots: boolean;
  notifyOnFoalingAlerts: boolean;
  note: string;
  mares: ClientFoalingShareMare[];
};

export type SharedReminder = {
  id: string;
  reminderType: string;
  title: string;
  dueAt: string;
  status: string;
};

export type SharedPhotoCheckin = {
  id: string;
  marePhotoUrl: string | null;
  bagPhotoUrl: string | null;
  udderStage: string;
  bagReadiness: string;
  checkedInAt: string;
  notes: string;
};

export type SharedCamera = {
  watchState: string;
  latestFrameUrl: string | null;
  observedAt: string;
};

export type SharedFoalingMare = {
  mareId: string;
  horseName: string;
  status: string;
  stallionName: string;
  breedDate: string;
  conceptionDate: string;
  day320Date: string;
  expectedFoalingDate: string;
  daysUntilFoaling: number | null;
  recipIdentifier: string;
  pregnancyStatus: string;
  collarNumber: string;
  marePhotoUrl: string | null;
  foalingWatchActive: boolean;
  reminders: SharedReminder[];
  photoCheckins: SharedPhotoCheckin[];
  camera: SharedCamera | null;
};

export type SharedFoalingStable = {
  stableId: string;
  stableName: string;
  barnContact: { name: string };
  note: string;
  mares: SharedFoalingMare[];
};

export type SharedFoalingTracker = {
  stables: SharedFoalingStable[];
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseLookup(body: unknown): { members: ShareLookupMember[]; billingClients: ShareLookupBillingClient[]; results: ShareLookupResult[] } {
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const members = (Array.isArray(bag.members) ? bag.members : []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = text(item.clientUserId) || text(item.id);
    if (!id) return [];
    return [{
      kind: "member" as const,
      id,
      clientUserId: id,
      displayName: text(item.displayName) || text(item.email) || "Stayblz member",
      email: text(item.email),
      avatar: text(item.avatar) || null,
    }];
  });
  const billingClients = (Array.isArray(bag.billingClients) ? bag.billingClients : []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = text(item.billingClientId) || text(item.id);
    if (!id) return [];
    const name = text(item.displayName) || text(item.name) || "Barn Office client";
    return [{
      kind: "billing_client" as const,
      id,
      billingClientId: id,
      displayName: name,
      name,
      email: text(item.email),
    }];
  });
  const parsedResults: ShareLookupResult[] = Array.isArray(bag.results)
    ? bag.results.flatMap((row): ShareLookupResult[] => {
        if (!row || typeof row !== "object") return [];
        const item = row as Record<string, unknown>;
        if (item.kind === "billing_client") {
          return billingClients.filter((client) => client.id === (text(item.billingClientId) || text(item.id)));
        }
        return members.filter((member) => member.id === (text(item.clientUserId) || text(item.id)));
      })
    : [...members, ...billingClients];
  return { members, billingClients, results: parsedResults.length ? parsedResults : [...members, ...billingClients] };
}

function parseShareMare(row: unknown): ClientFoalingShareMare | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const id = text(item.mareId) || text(item.id);
  if (!id) return null;
  return {
    id,
    mareId: id,
    memberHorseId: text(item.memberHorseId),
    horseName: text(item.horseName) || text(item.name) || "Mare",
    stallionName: text(item.stallionName) || text(item.stallion),
    dueDate: text(item.dueDate) || text(item.expectedFoalingDate),
  };
}

export function parseShare(row: unknown): ClientFoalingShare | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const id = text(item.id);
  if (!id) return null;
  const token = text(item.shareToken);
  const path = text(item.sharePath) || (token ? `/foaling-tracker/${token}` : "");
  return {
    id,
    clientUserId: text(item.clientUserId) || null,
    billingClientId: text(item.billingClientId) || null,
    clientName: text(item.clientName) || "Client",
    clientEmail: text(item.clientEmail),
    shareToken: token,
    sharePath: path,
    active: item.active !== false,
    includePhotoCheckins: bool(item.includePhotoCheckins, true),
    includeShotReminders: bool(item.includeShotReminders, true),
    includeCameraSnapshots: bool(item.includeCameraSnapshots, false),
    notifyOnFoalingAlerts: bool(item.notifyOnFoalingAlerts, true),
    note: text(item.note),
    mares: (Array.isArray(item.mares) ? item.mares : []).flatMap((mare) => {
      const parsed = parseShareMare(mare);
      return parsed ? [parsed] : [];
    }),
  };
}

export function parseShares(body: unknown): ClientFoalingShare[] {
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const rows = Array.isArray(bag.shares) ? bag.shares : Array.isArray(body) ? body : [];
  return rows.flatMap((row) => {
    const share = parseShare(row);
    return share ? [share] : [];
  });
}

function parseReminder(row: unknown): SharedReminder | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const id = text(item.id);
  if (!id) return null;
  return {
    id,
    reminderType: text(item.reminderType),
    title: text(item.title) || "Reminder",
    dueAt: text(item.dueAt),
    status: text(item.status),
  };
}

function parseCheckin(row: unknown): SharedPhotoCheckin | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const id = text(item.id);
  if (!id) return null;
  return {
    id,
    marePhotoUrl: text(item.marePhotoUrl) || null,
    bagPhotoUrl: text(item.bagPhotoUrl) || null,
    udderStage: text(item.udderStage),
    bagReadiness: text(item.bagReadiness) || text(item.udderStage),
    checkedInAt: text(item.checkedInAt),
    notes: text(item.notes),
  };
}

function parseCamera(row: unknown): SharedCamera | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  return {
    watchState: text(item.watchState) || text(item.status),
    latestFrameUrl: text(item.latestFrameUrl) || null,
    observedAt: text(item.observedAt),
  };
}

function parseMare(row: unknown): SharedFoalingMare | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const mareId = text(item.mareId) || text(item.id);
  if (!mareId) return null;
  return {
    mareId,
    horseName: text(item.horseName) || text(item.name) || "Mare",
    status: text(item.status),
    stallionName: text(item.stallionName),
    breedDate: text(item.breedDate),
    conceptionDate: text(item.conceptionDate),
    day320Date: text(item.day320Date),
    expectedFoalingDate: text(item.expectedFoalingDate),
    daysUntilFoaling: numOrNull(item.daysUntilFoaling),
    recipIdentifier: text(item.recipIdentifier),
    pregnancyStatus: text(item.pregnancyStatus),
    collarNumber: text(item.collarNumber),
    marePhotoUrl: text(item.marePhotoUrl) || null,
    foalingWatchActive: item.foalingWatchActive === true,
    reminders: (Array.isArray(item.reminders) ? item.reminders : []).flatMap((entry) => {
      const parsed = parseReminder(entry);
      return parsed ? [parsed] : [];
    }),
    photoCheckins: (Array.isArray(item.photoCheckins) ? item.photoCheckins : []).flatMap((entry) => {
      const parsed = parseCheckin(entry);
      return parsed ? [parsed] : [];
    }),
    camera: item.camera == null ? null : parseCamera(item.camera),
  };
}

export function parseTracker(body: unknown): SharedFoalingTracker {
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const stables = (Array.isArray(bag.stables) ? bag.stables : []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const contact = item.barnContact && typeof item.barnContact === "object" ? (item.barnContact as Record<string, unknown>) : {};
    return [{
      stableId: text(item.stableId),
      stableName: text(item.stableName) || "Barn",
      barnContact: { name: text(contact.name) || "Barn" },
      note: text(item.note),
      mares: (Array.isArray(item.mares) ? item.mares : []).flatMap((mare) => {
        const parsed = parseMare(mare);
        return parsed ? [parsed] : [];
      }),
    }];
  });
  return { stables };
}

export function countdownLabel(days: number | null | undefined, status?: string): string {
  if (status === "foaled") return "Foaled";
  if (days == null) return "";
  if (days === 0) return "Due today";
  if (days === 1) return "1 day";
  if (days > 1) return `${days} days`;
  if (days === -1) return "1 day overdue";
  return `${Math.abs(days)} days overdue`;
}

export const SHARE_TOGGLE_DEFAULTS = {
  includePhotoCheckins: true,
  includeShotReminders: true,
  includeCameraSnapshots: false,
  notifyOnFoalingAlerts: true,
} as const;
