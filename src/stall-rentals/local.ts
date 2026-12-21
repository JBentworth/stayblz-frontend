import { zoneDateInput } from "../appTime";
import { ledgerBalance, monthlyCharge } from "./parse";
import type {
  CreateRentalInput,
  RecordPaymentInput,
  StallBoard,
  StallPerson,
  StallRental,
  UpdateRentalInput,
} from "./types";

const KEY = "stayblz.stallRentals.preview.v1";

type Store = { rentals: StallRental[] };

function uid() {
  return crypto.randomUUID();
}

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Store) : { rentals: [] };
    return { rentals: Array.isArray(parsed.rentals) ? parsed.rentals : [] };
  } catch {
    return { rentals: [] };
  }
}

function write(store: Store) {
  localStorage.setItem(KEY, JSON.stringify(store));
}

function currentPeriod() {
  return zoneDateInput().slice(0, 7);
}

function withLedger(rental: StallRental): StallRental {
  const monthlyChargeCents = monthlyCharge(rental.stallCount, rental.monthlyPricePerStallCents);
  return { ...rental, monthlyChargeCents, balanceCents: ledgerBalance(rental.charges, rental.payments) };
}

function ensureMonth(rental: StallRental, period = currentPeriod()): StallRental {
  if (rental.charges.some((row) => row.period === period)) return withLedger(rental);
  const next: StallRental = {
    ...rental,
    charges: [
      {
        id: uid(),
        period,
        amountCents: monthlyCharge(rental.stallCount, rental.monthlyPricePerStallCents),
        stallCount: rental.stallCount,
        monthlyPricePerStallCents: rental.monthlyPricePerStallCents,
        createdAt: new Date().toISOString(),
      },
      ...rental.charges,
    ],
  };
  return withLedger(next);
}

function saveRental(rental: StallRental) {
  const store = read();
  const next = store.rentals.filter((row) => row.id !== rental.id);
  next.push(rental);
  write({ rentals: next });
  return rental;
}

export function localBoard(user: StallPerson): StallBoard {
  const store = read();
  const rentals = store.rentals.map((row) => ensureMonth(row));
  write({ rentals });
  return {
    asLandlord: rentals.filter((row) => row.landlord.id === user.id),
    asRenter: rentals.filter((row) => row.renter.id === user.id),
    preview: true,
  };
}

export function localRental(id: string): StallRental | null {
  const found = read().rentals.find((row) => row.id === id);
  return found ? ensureMonth(found) : null;
}

export function localCreate(landlord: StallPerson, input: CreateRentalInput): StallRental {
  const rental = ensureMonth({
    id: uid(),
    landlord,
    renter: { id: input.renterId, name: input.renterName },
    stallCount: input.stallCount,
    monthlyPricePerStallCents: input.monthlyPricePerStallCents,
    monthlyChargeCents: monthlyCharge(input.stallCount, input.monthlyPricePerStallCents),
    barnName: input.barnName,
    note: input.note,
    status: "active",
    balanceCents: 0,
    charges: [],
    payments: [],
  });
  return saveRental(rental);
}

export function localUpdate(id: string, landlordId: string, input: UpdateRentalInput): StallRental {
  const current = localRental(id);
  if (!current || current.landlord.id !== landlordId) throw new Error("Only the landlord can change this rental.");
  const period = currentPeriod();
  const charges = current.charges.map((row) =>
    row.period === period
      ? {
          ...row,
          stallCount: input.stallCount,
          monthlyPricePerStallCents: input.monthlyPricePerStallCents,
          amountCents: monthlyCharge(input.stallCount, input.monthlyPricePerStallCents),
        }
      : row,
  );
  return saveRental(
    withLedger({
      ...current,
      stallCount: input.stallCount,
      monthlyPricePerStallCents: input.monthlyPricePerStallCents,
      barnName: input.barnName,
      note: input.note,
      charges,
    }),
  );
}

export function localCharge(id: string, period = currentPeriod()): StallRental {
  const current = localRental(id);
  if (!current) throw new Error("That rental is not on this device.");
  return saveRental(ensureMonth(current, period));
}

export function localPay(id: string, actor: StallPerson, input: RecordPaymentInput): StallRental {
  const current = localRental(id);
  if (!current) throw new Error("That rental is not on this device.");
  if (current.landlord.id !== actor.id && current.renter.id !== actor.id) {
    throw new Error("Only the landlord or the renter can record a payment.");
  }
  return saveRental(
    withLedger({
      ...current,
      payments: [
        {
          id: uid(),
          amountCents: input.amountCents,
          paidOn: input.paidOn,
          method: input.method,
          note: input.note,
          recordedBy: actor,
          recordedAt: new Date().toISOString(),
        },
        ...current.payments,
      ],
    }),
  );
}
