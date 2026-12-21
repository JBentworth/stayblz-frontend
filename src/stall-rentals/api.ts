import { api, ApiError } from "../api";
import { localBoard, localCharge, localCreate, localPay, localRental, localUpdate } from "./local";
import { parseBoard, parseRentalPayload } from "./parse";
import type {
  CreateRentalInput,
  RecordPaymentInput,
  StallBoard,
  StallPerson,
  StallRental,
  UpdateRentalInput,
} from "./types";

let previewLedger = false;

function missingRoute(error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.code === "route_not_found");
}

async function withPreview<T>(live: () => Promise<T>, fallback: () => T): Promise<T> {
  if (previewLedger) return fallback();
  try {
    return await live();
  } catch (error) {
    if (missingRoute(error)) {
      previewLedger = true;
      return fallback();
    }
    throw error;
  }
}

export async function loadBoard(user: StallPerson): Promise<StallBoard> {
  try {
    const board = parseBoard(await api.get<unknown>("/api/stall-rentals"), user.id, false);
    previewLedger = false;
    return board;
  } catch (error) {
    if (missingRoute(error)) {
      previewLedger = true;
      return localBoard(user);
    }
    throw error;
  }
}

export async function loadRental(id: string, user: StallPerson): Promise<StallRental> {
  return withPreview(
    async () => {
      const rental = parseRentalPayload(await api.get<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}`));
      if (!rental) throw new Error("That rental could not be read.");
      return rental;
    },
    () => {
      const rental = localRental(id);
      if (!rental) throw new Error("That rental is not on this device.");
      if (rental.landlord.id !== user.id && rental.renter.id !== user.id) throw new Error("You don't have access to this.");
      return rental;
    },
  );
}

export async function createRental(user: StallPerson, input: CreateRentalInput): Promise<StallRental> {
  return withPreview(
    async () => {
      const rental = parseRentalPayload(
        await api.post<unknown>("/api/stall-rentals", {
          renterId: input.renterId,
          stallCount: input.stallCount,
          monthlyPricePerStallCents: input.monthlyPricePerStallCents,
          barnName: input.barnName,
          note: input.note,
        }),
      );
      if (!rental) throw new Error("The rental was saved, but the answer could not be read.");
      return rental;
    },
    () => localCreate(user, input),
  );
}

export async function updateRental(id: string, user: StallPerson, input: UpdateRentalInput): Promise<StallRental> {
  return withPreview(
    async () => {
      const rental = parseRentalPayload(
        await api.patch<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}`, {
          stallCount: input.stallCount,
          monthlyPricePerStallCents: input.monthlyPricePerStallCents,
          barnName: input.barnName,
          note: input.note,
        }),
      );
      if (!rental) throw new Error("The rental was saved, but the answer could not be read.");
      return rental;
    },
    () => localUpdate(id, user.id, input),
  );
}

export async function addMonthCharge(id: string, period?: string): Promise<StallRental> {
  return withPreview(
    async () => {
      const rental = parseRentalPayload(
        await api.post<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}/charges`, period ? { period } : {}),
      );
      if (!rental) throw new Error("The monthly charge could not be read.");
      return rental;
    },
    () => localCharge(id, period),
  );
}

export async function recordPayment(id: string, user: StallPerson, input: RecordPaymentInput): Promise<StallRental> {
  return withPreview(
    async () => {
      const rental = parseRentalPayload(
        await api.post<unknown>(`/api/stall-rentals/${encodeURIComponent(id)}/payments`, {
          amountCents: input.amountCents,
          paidOn: input.paidOn,
          method: input.method,
          note: input.note,
        }),
      );
      if (!rental) throw new Error("The payment was saved, but the answer could not be read.");
      return rental;
    },
    () => localPay(id, user, input),
  );
}
