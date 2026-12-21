import { api } from "../api";
import { zoneDateInput } from "../appTime";
import { parseBoard, parseRentalPayload } from "./parse";
import type {
  CreateRentalInput,
  RecordPaymentInput,
  StallBoard,
  StallPerson,
  StallRental,
  UpdateRentalInput,
} from "./types";

function methodForApi(method: RecordPaymentInput["method"]) {
  return method === "transfer" ? "bank_transfer" : method;
}

export async function loadBoard(user: StallPerson): Promise<StallBoard> {
  return parseBoard(await api.get<unknown>("/api/stall-rentals"), user.id);
}

export async function loadRental(id: string): Promise<StallRental> {
  const rental = parseRentalPayload(await api.get<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}`));
  if (!rental) throw new Error("That rental could not be read.");
  return rental;
}

export async function createRental(input: CreateRentalInput): Promise<StallRental> {
  const rental = parseRentalPayload(
    await api.post<unknown>("/api/stall-rentals", {
      renterUserId: input.renterId,
      renterName: input.renterName,
      stallCount: input.stallCount,
      priceCentsPerStall: input.monthlyPricePerStallCents,
      startOn: zoneDateInput(),
      notes: input.note,
    }),
  );
  if (!rental) throw new Error("The rental was saved, but the answer could not be read.");
  return rental;
}

export async function updateRental(id: string, input: UpdateRentalInput): Promise<StallRental> {
  const rental = parseRentalPayload(
    await api.patch<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}`, {
      stallCount: input.stallCount,
      priceCentsPerStall: input.monthlyPricePerStallCents,
      renterName: input.barnName,
      notes: input.note,
    }),
  );
  if (!rental) throw new Error("The rental was saved, but the answer could not be read.");
  return rental;
}

export async function recordPayment(id: string, input: RecordPaymentInput): Promise<StallRental> {
  const rental = parseRentalPayload(
    await api.post<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}/payments`, {
      amountCents: input.amountCents,
      paidOn: input.paidOn,
      method: methodForApi(input.method),
      direction: "renter_to_landlord",
      note: input.note,
    }),
  );
  if (!rental) throw new Error("The payment was saved, but the answer could not be read.");
  return rental;
}
