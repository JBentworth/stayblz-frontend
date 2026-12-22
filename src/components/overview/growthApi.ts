import { api, ApiError } from "../../api";

export type VisitKind = "entry" | "result" | "scratch";

export type VisitItem = {
  id: string;
  kind: VisitKind;
  horse: string;
  detail: string;
  href: string | null;
};

export type ChecklistStep = {
  key: string;
  label: string;
  href: string;
  done: boolean;
  hint?: string;
};

export type GrowthSnapshot = {
  items: VisitItem[];
  steps: ChecklistStep[] | null;
  dismissed: boolean;
  inviteUrl: string | null;
  /** null when the API did not send a count. */
  joined: number | null;
  /** The growth route is missing or refused. Empty states still render. */
  offline: boolean;
};

const EMPTY: GrowthSnapshot = { items: [], steps: null, dismissed: false, inviteUrl: null, joined: null, offline: true };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function kindOf(value: unknown): VisitKind | null {
  const raw = text(value).toLowerCase();
  if (raw === "entry" || raw === "entries" || raw === "entered") return "entry";
  if (raw === "result" || raw === "results") return "result";
  if (raw === "scratch" || raw === "scratches" || raw === "scratched") return "scratch";
  return null;
}

function oneItem(value: unknown, fallback: VisitKind, index: number): VisitItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const horse = text(row.horseName || row.horse || row.name);
  const kind = kindOf(row.kind || row.type) ?? fallback;
  const detail = text(row.summary || row.detail || row.text || row.race || row.track);
  if (!horse && !detail) return null;
  const href = text(row.href || row.url || row.path);
  return {
    id: text(row.id) || `${kind}-${horse}-${index}`,
    kind,
    horse: horse || "A horse you follow",
    detail,
    href: href.startsWith("/") && !href.startsWith("//") ? href : null,
  };
}

function list(value: unknown, kind: VisitKind): VisitItem[] {
  if (!Array.isArray(value)) return [];
  return value.map((row, index) => oneItem(row, kind, index)).filter((row): row is VisitItem => !!row);
}

const STEP_DEFAULTS: Record<string, { label: string; href: string }> = {
  profile: { label: "Complete your profile", href: "/account" },
  horse: { label: "Add a horse", href: "/account/horses?edit=new" },
  add_horse: { label: "Add a horse", href: "/account/horses?edit=new" },
  follow: { label: "Follow a horse", href: "/stayblz-data" },
  follow_horse: { label: "Follow a horse", href: "/stayblz-data" },
  community: { label: "Connect with members", href: "/community?tab=members" },
  members: { label: "Connect with members", href: "/community?tab=members" },
  alerts: { label: "Turn on alerts", href: "/account/notifications" },
  enable_alerts: { label: "Turn on alerts", href: "/account/notifications" },
  claim: { label: "Explore Claim Game", href: "/claim-game" },
  claim_game: { label: "Explore Claim Game", href: "/claim-game" },
  nominations: { label: "Explore Nominations", href: "/nominations" },
  invite: { label: "Invite / Share", href: "#gd-invite" },
  share_or_invite: { label: "Share a horse or invite someone", href: "" },
};

function stepsOf(value: unknown): ChecklistStep[] | null {
  const source = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as { steps?: unknown }).steps)
      ? (value as { steps: unknown[] }).steps
      : null;
  if (!source) return null;
  const steps = source
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const item = row as Record<string, unknown>;
      const key = text(item.key || item.id);
      const known = STEP_DEFAULTS[key];
      const label = text(item.label) || known?.label;
      if (!key || !label) return null;
      const raw = text(item.href || item.to);
      const knownHref = known?.href ?? "";
      const href = raw || knownHref;
      const safe = href.startsWith("/") || href.startsWith("#") ? href : knownHref.startsWith("/") || knownHref.startsWith("#") ? knownHref : "";
      const done = item.done === true || item.complete === true || item.completed === true;
      return { key, label, href: safe, done };
    })
    .filter((step): step is ChecklistStep => !!step);
  return steps.length ? steps : null;
}

export function parseGrowth(body: unknown): GrowthSnapshot {
  if (!body || typeof body !== "object") return { ...EMPTY, offline: false };
  const root = body as Record<string, unknown>;
  const since = (root.sinceLastVisit && typeof root.sinceLastVisit === "object" ? root.sinceLastVisit : root.since && typeof root.since === "object" ? root.since : root) as Record<string, unknown>;
  const items = [
    ...list(since.entries ?? root.entries, "entry"),
    ...list(since.results ?? root.results, "result"),
    ...list(since.scratches ?? root.scratches, "scratch"),
    ...list(since.items ?? since.changes, "entry"),
  ];
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const key = `${item.kind}|${item.horse.toLowerCase()}|${item.detail.toLowerCase()}|${item.href ?? ""}`;
    if (seen.has(item.id) || seen.has(key)) return false;
    seen.add(item.id);
    seen.add(key);
    return true;
  });
  const checklist = root.checklist && typeof root.checklist === "object" ? (root.checklist as Record<string, unknown>) : null;
  const referral = root.referral && typeof root.referral === "object" ? (root.referral as Record<string, unknown>) : null;
  const joinedRaw = referral ? referral.joined ?? referral.joinedFriends ?? referral.friends ?? referral.count : null;
  const invite = text(referral?.inviteUrl || referral?.url);
  return {
    items: unique,
    steps: stepsOf(checklist ?? root.steps),
    dismissed: checklist?.dismissed === true || root.checklistDismissed === true,
    inviteUrl: invite.startsWith("http") || invite.startsWith("/") ? invite : null,
    joined: typeof joinedRaw === "number" && Number.isFinite(joinedRaw) ? Math.max(0, Math.floor(joinedRaw)) : null,
    offline: false,
  };
}

export async function loadGrowth(signal?: AbortSignal): Promise<GrowthSnapshot> {
  try {
    const body = await api.get<unknown>("/api/dashboard/growth", { signal });
    return parseGrowth(body);
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    if (error instanceof ApiError && error.status === 401) return EMPTY;
    return EMPTY;
  }
}

export function markVisit(): Promise<void> {
  return api.post("/api/dashboard/visit", {}).then(() => undefined);
}

export function dismissChecklist(): Promise<void> {
  return api.post("/api/dashboard/checklist/dismiss", {}).then(() => undefined);
}
