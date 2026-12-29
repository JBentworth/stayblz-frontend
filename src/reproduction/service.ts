import type { IcsiSession, IcsiStatus, ServiceMode } from "./types";

export type BarnClient = { id: string; name: string; email?: string; phone?: string; archived?: boolean };

const ICSI_STATUSES: IcsiStatus[] = [
  "scheduled",
  "aspirated",
  "in_lab",
  "embryos_frozen",
  "transferred",
  "failed",
  "canceled",
];

export function readServiceMode(value: unknown): ServiceMode {
  return value === "outsourced" ? "outsourced" : "in_house";
}

export function textOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function serviceBadgeLabel(mode: unknown, providerName?: unknown): string {
  const serviceMode = readServiceMode(mode);
  if (serviceMode !== "outsourced") return "In-house";
  const provider = textOrNull(providerName);
  return provider ? `Outsourced · ${provider}` : "Outsourced";
}

export function locationBadgeLabel(locationName: unknown): string | null {
  return textOrNull(locationName);
}

export function matchesServiceFilter(mode: unknown, filter: string): boolean {
  if (!filter || filter === "all") return true;
  return readServiceMode(mode) === filter;
}

export function servicePayload(input: {
  serviceMode: ServiceMode;
  providerName?: string | null;
  locationName?: string | null;
}) {
  const serviceMode = readServiceMode(input.serviceMode);
  return {
    serviceMode,
    providerName: serviceMode === "outsourced" ? textOrNull(input.providerName) : null,
    locationName: textOrNull(input.locationName),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function asDay(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.slice(0, 10);
}

export function readIcsiStatus(value: unknown): IcsiStatus {
  return ICSI_STATUSES.includes(value as IcsiStatus) ? (value as IcsiStatus) : "scheduled";
}

export function normalizeIcsiSession(row: unknown): IcsiSession | null {
  const bag = asRecord(row);
  if (!bag || typeof bag.id !== "string") return null;
  const clinicName = textOrNull(bag.clinicName ?? bag.clinic_name) ?? "";
  const labName = textOrNull(bag.labName ?? bag.lab_name) ?? "";
  const providerName = textOrNull(bag.providerName ?? bag.provider_name) ?? (clinicName || labName || null);
  return {
    id: bag.id,
    donorHorseId: textOrNull(bag.donorHorseId ?? bag.donor_horse_id),
    donorMareName: textOrNull(bag.donorMareName ?? bag.donor_mare_name) ?? "",
    stallionId: textOrNull(bag.stallionId ?? bag.stallion_id),
    stallionName: textOrNull(bag.stallionName ?? bag.stallion_name) ?? "",
    aspirationDate: asDay(bag.aspirationDate ?? bag.aspiration_date),
    clinicName,
    labName,
    serviceMode: readServiceMode(bag.serviceMode ?? bag.service_mode ?? "outsourced"),
    providerName,
    locationName: textOrNull(bag.locationName ?? bag.location_name),
    status: readIcsiStatus(bag.status),
    oocytesCollected: asInt(bag.oocytesCollected ?? bag.oocytes_collected),
    oocytesMatured: asInt(bag.oocytesMatured ?? bag.oocytes_matured),
    oocytesCleaved: asInt(bag.oocytesCleaved ?? bag.oocytes_cleaved),
    embryosProduced: asInt(bag.embryosProduced ?? bag.embryos_produced),
    ownership: bag.ownership === "client" ? "client" : "stable",
    billingClientId: textOrNull(bag.billingClientId ?? bag.billing_client_id),
    clientName: textOrNull(bag.clientName ?? bag.client_name) ?? "",
    notes: typeof bag.notes === "string" ? bag.notes : "",
    createdAt: typeof bag.createdAt === "string" ? bag.createdAt : typeof bag.created_at === "string" ? bag.created_at : "",
    updatedAt: typeof bag.updatedAt === "string" ? bag.updatedAt : typeof bag.updated_at === "string" ? bag.updated_at : "",
  };
}

export function icsiSessionsFrom(body: unknown): IcsiSession[] {
  const bag = asRecord(body);
  const rows = Array.isArray(body)
    ? body
    : Array.isArray(bag?.sessions)
      ? bag.sessions
      : Array.isArray(bag?.icsiSessions)
        ? bag.icsiSessions
        : Array.isArray(bag?.items)
          ? bag.items
          : [];
  return rows.map(normalizeIcsiSession).filter((row): row is IcsiSession => !!row);
}

export function barnClientsFrom(body: unknown): BarnClient[] {
  const bag = asRecord(body);
  const rows = Array.isArray(bag?.clients) ? bag.clients : Array.isArray(body) ? body : [];
  const clients: BarnClient[] = [];
  for (const row of rows) {
    const item = asRecord(row);
    if (!item || typeof item.id !== "string" || item.archived === true) continue;
    clients.push({
      id: item.id,
      name: textOrNull(item.name) ?? "Client",
      email: textOrNull(item.email) ?? "",
      phone: textOrNull(item.phone) ?? "",
      archived: false,
    });
  }
  return clients;
}

export function withServiceFields<T extends Record<string, unknown>>(row: T): T & {
  serviceMode: ServiceMode;
  providerName: string | null;
  locationName: string | null;
} {
  return {
    ...row,
    serviceMode: readServiceMode(row.serviceMode ?? row.service_mode),
    providerName: textOrNull(row.providerName ?? row.provider_name),
    locationName: textOrNull(row.locationName ?? row.location_name),
  };
}
