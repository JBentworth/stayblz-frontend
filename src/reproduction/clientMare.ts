import { enrollableMares, type EnrollHorse } from "./enrollMares";
import { servicePayload } from "./service";

export type InventoryMare = EnrollHorse & {
  ownership?: string;
  clientName?: string;
  billingClientId?: string | null;
};

export type ClientMareDraft = {
  horseName: string;
  clientName: string;
  billingClientId: string;
  stableName: string;
  acquiredAt: string;
};

/** POST /api/inventory body for a new client-owned mare. Age and saddlecloth are numbers. */
export function clientMareInventoryBody(draft: ClientMareDraft): Record<string, unknown> {
  return {
    horseName: draft.horseName.trim(),
    breed: "Thoroughbred",
    age: 0,
    sex: "Mare",
    status: "Breeding",
    ownership: "client",
    clientName: draft.clientName.trim(),
    clientUserId: null,
    billingClientId: draft.billingClientId || null,
    stable: draft.stableName,
    valueUsd: 0,
    acquiredAt: draft.acquiredAt,
    saddlecloth: 0,
  };
}

export function clientMareEnrollBody(input: {
  memberHorseId: string;
  billingClientId: string;
  clientName: string;
}): Record<string, unknown> {
  return {
    memberHorseId: input.memberHorseId,
    role: "broodmare",
    ownership: "client",
    billingClientId: input.billingClientId || null,
    clientName: input.clientName.trim(),
    ...servicePayload({ serviceMode: "in_house", locationName: "At Ranch" }),
  };
}

export function enrollExistingMareBody(horse: InventoryMare): Record<string, unknown> {
  const client = horse.ownership === "client";
  return {
    memberHorseId: horse.id,
    role: "broodmare",
    ownership: client ? "client" : "stable",
    billingClientId: client ? horse.billingClientId || null : null,
    clientName: client ? horse.clientName ?? "" : "",
    ...servicePayload({ serviceMode: "in_house", locationName: "At Ranch" }),
  };
}

export function marePickerLabel(name: string, ownership?: string, clientName?: string): string {
  const client = (clientName ?? "").trim();
  if (ownership === "client" && client) return `${name} · ${client}`;
  return name;
}

export function inventoryItemId(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const bag = body as { item?: { id?: unknown }; id?: unknown };
  if (typeof bag.item?.id === "string" && bag.item.id) return bag.item.id;
  if (typeof bag.id === "string" && bag.id) return bag.id;
  return "";
}

export function unenrolledInventoryMares<T extends InventoryMare>(barn: T[], enrolledIds: Iterable<string>): T[] {
  return enrollableMares(barn, enrolledIds, true);
}

export function clientMareDraftError(
  draft: Pick<ClientMareDraft, "horseName" | "clientName" | "billingClientId">,
  options: { requireBillingClient?: boolean } = {},
): string {
  if (!draft.horseName.trim()) return "Enter the mare's name.";
  if (options.requireBillingClient) {
    if (!draft.billingClientId) return "Choose the Barn Office client who will be billed.";
    return "";
  }
  if (!draft.billingClientId && !draft.clientName.trim()) return "Choose a Barn Office client, or type the client's name.";
  return "";
}
