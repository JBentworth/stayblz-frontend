import { api, ApiError } from "../api";

export type HandoffRole = "trainer" | "breeding_farm" | "sale" | "auction_consignment";
export type StatusKey = "sent" | "pending" | "accepted" | "returned" | "declined" | "canceled";
export type Display = { key: StatusKey; label: string };

export type HandoffHorse = {
  id: string;
  name: string;
  breed?: string;
  sex?: string;
  foaledYear?: number | null;
  sire?: string;
  dam?: string;
  color?: string;
  status?: string;
  trainer?: string;
  location?: string;
  description?: string;
  photoUrl: string | null;
  handoffStatus?: Display;
  returnedAt?: string | null;
  returnStrategy?: string | null;
  strategyUpdatedAt?: string | null;
};

export type OwnerHandoff = {
  id: string;
  recipientRole: HandoffRole;
  recipientRoleLabel: string;
  recipientName: string;
  recipientPhone: string | null;
  recipientEmail: string | null;
  note: string | null;
  status: string;
  display: Display;
  shareUrl: string;
  sentAt: string;
  openedAt: string | null;
  acceptedAt: string | null;
  returnedAt: string | null;
  lastRemindedAt: string | null;
  reminderCount: number;
  delivery: { sms: string; email: string };
  horses: HandoffHorse[];
};

export type CareHandoff = {
  id: string;
  token: string;
  senderName: string;
  recipientRole: HandoffRole;
  recipientRoleLabel: string;
  note: string | null;
  acceptedAt: string | null;
  status: string;
  display: Display;
  horses: HandoffHorse[];
};

export type HandoffPreview = {
  valid: boolean;
  status: string;
  display: Display;
  senderName: string;
  recipientName: string;
  recipientRole: HandoffRole;
  recipientRoleLabel: string;
  note: string | null;
  sentAt: string;
  acceptedByMe: boolean;
  acceptedByOther: boolean;
  isSender: boolean;
  horses: HandoffHorse[];
};

export type CareDetail = {
  handoffId: string;
  senderName: string;
  recipientRole: HandoffRole;
  recipientRoleLabel: string;
  note: string | null;
  returnedAt: string | null;
  horse: HandoffHorse & { photos: { id: string; caption: string; url: string }[] };
  vetRecords: { id: string; kind: string; date: string; notes: string; expiresOn: string | null; nextDue: string | null; shoeType: string }[];
  raceHistory: { id: string; date: string; track: string; raceName: string; distance: string; surface: string; finish: number | null; fieldSize: number | null; earningsCents: number; notes: string }[];
  papers: { id: string; kind: string; title: string; expiresOn: string | null }[];
};

export const HANDOFF_TOKEN = /^[0-9a-f]{64}$/;

export const handoffs = {
  list: () => api.get<{ handoffs: OwnerHandoff[] }>("/api/horse-handoffs", { cache: "no-store" }),
  create: (
    body: { horseIds: string[]; recipientRole: HandoffRole; recipientName: string; phone?: string; email?: string; note?: string },
    idempotencyKey?: string,
  ) =>
    api.post<{ handoff: OwnerHandoff; deduplicated?: boolean }>(
      "/api/horse-handoffs",
      body,
      idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined,
    ),
  resend: (id: string) => api.post<{ handoff: OwnerHandoff }>(`/api/horse-handoffs/${id}/resend`, {}),
  cancel: (id: string) => api.post<{ handoff: OwnerHandoff }>(`/api/horse-handoffs/${id}/cancel`, {}),
  strategy: (id: string, horseId: string, body: { strategy?: string; status?: string }) =>
    api.patch<{ handoff: OwnerHandoff }>(`/api/horse-handoffs/${id}/horses/${horseId}/strategy`, body),
  preview: (token: string) => api.get<HandoffPreview>(`/api/public/handoffs/${encodeURIComponent(token)}`, { cache: "no-store" }),
  accept: (token: string) => api.post<{ ok: boolean; landing: string; alreadyAccepted: boolean }>(`/api/public/handoffs/${encodeURIComponent(token)}/accept`, {}),
  decline: (token: string) => api.post<{ ok: boolean }>(`/api/public/handoffs/${encodeURIComponent(token)}/decline`, {}),
  care: () => api.get<{ handoffs: CareHandoff[] }>("/api/horse-handoffs/care", { cache: "no-store" }),
  careHorse: (id: string, horseId: string) => api.get<CareDetail>(`/api/horse-handoffs/${id}/horses/${horseId}`, { cache: "no-store" }),
  returnHorse: (id: string, horseId: string) => api.post<{ ok: boolean }>(`/api/horse-handoffs/${id}/horses/${horseId}/return`, {}),
};

export function schemaPending(err: unknown) {
  return err instanceof ApiError && (err.code === "schema_pending" || err.status === 501 || err.code === "route_not_found");
}

export function errorMessage(err: unknown, fallback: string) {
  if (schemaPending(err)) return "Horse handoffs aren't switched on yet. Try again soon.";
  return err instanceof Error && err.message ? err.message : fallback;
}

export function when(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Denver" }) + " MT";
}

export function deliveryText(d: { sms: string; email: string }) {
  const parts: string[] = [];
  if (d.sms === "sent") parts.push("Text sent");
  if (d.email === "sent") parts.push("Email sent");
  if (d.sms === "failed") parts.push("Text failed");
  if (d.email === "failed") parts.push("Email failed");
  if (!parts.length) return "Link ready to share";
  const sentAny = d.sms === "sent" || d.email === "sent";
  if (d.sms === "failed" || d.email === "failed") parts.push(sentAny ? "copy the link for the rest" : "copy the link and share it yourself");
  else if (d.sms === "off" || d.email === "off") parts.push("share the link for the rest");
  return parts.join(" · ");
}

/** The request got no answer (dropped connection or time limit), so the handoff may still have been created. */
export function unconfirmed(err: unknown) {
  return err instanceof ApiError && (err.code === "network" || err.code === "timeout" || err.code === "server_unavailable");
}

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").slice(-10);

/** Finds a handoff this sheet's send may already have created, so a lost answer doesn't lead to a second send. */
export function findRecentMatch(
  list: OwnerHandoff[],
  want: { horseIds: string[]; recipientRole: HandoffRole; recipientName: string; phone?: string; email?: string },
  sinceMs: number,
) {
  const ids = [...want.horseIds].sort().join(",");
  return (
    list.find(
      (h) =>
        h.status === "sent" &&
        h.recipientRole === want.recipientRole &&
        h.recipientName.trim().toLowerCase() === want.recipientName.trim().toLowerCase() &&
        digits(h.recipientPhone) === digits(want.phone) &&
        (h.recipientEmail ?? "").toLowerCase() === (want.email ?? "").trim().toLowerCase() &&
        h.horses.map((x) => x.id).sort().join(",") === ids &&
        new Date(h.sentAt).getTime() >= sinceMs,
    ) ?? null
  );
}
