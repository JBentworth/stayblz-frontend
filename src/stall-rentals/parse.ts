import type { PaymentMethod, StallBoard, StallCharge, StallPayment, StallPerson, StallRental } from "./types";

const METHODS = new Set<PaymentMethod>(["cash", "check", "transfer", "other"]);

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function cents(value: unknown, dollars?: unknown): number {
  const fromCents = num(value);
  if (fromCents !== null) return Math.round(fromCents);
  const fromDollars = num(dollars);
  if (fromDollars !== null) return Math.round(fromDollars * 100);
  return 0;
}

function person(value: unknown, fallbackId = "", fallbackName = ""): StallPerson {
  const row = rec(value);
  const id = text(row.id) || text(row.userId) || text(row.user_id) || fallbackId;
  const name = text(row.name) || text(row.displayName) || text(row.display_name) || fallbackName || "Member";
  return { id, name };
}

function methodOf(value: unknown): PaymentMethod {
  const raw = text(value).toLowerCase();
  return METHODS.has(raw as PaymentMethod) ? (raw as PaymentMethod) : "other";
}

export function monthlyCharge(stallCount: number, priceCents: number): number {
  return Math.max(0, stallCount) * Math.max(0, priceCents);
}

export function ledgerBalance(charges: StallCharge[], payments: StallPayment[]): number {
  const billed = charges.reduce((sum, row) => sum + row.amountCents, 0);
  const paid = payments.reduce((sum, row) => sum + row.amountCents, 0);
  return billed - paid;
}

function parseCharge(value: unknown, rental: { stallCount: number; monthlyPricePerStallCents: number }): StallCharge | null {
  const row = rec(value);
  const period = text(row.period) || text(row.month);
  if (!/^\d{4}-\d{2}$/.test(period)) return null;
  const stallCount = Math.max(0, Math.round(num(row.stallCount) ?? num(row.stall_count) ?? rental.stallCount));
  const price = cents(row.monthlyPricePerStallCents ?? row.monthly_price_per_stall_cents, row.monthlyPricePerStall ?? row.pricePerStall);
  const amount = cents(row.amountCents ?? row.amount_cents, row.amount) || monthlyCharge(stallCount, price || rental.monthlyPricePerStallCents);
  return {
    id: text(row.id) || `${period}-${amount}`,
    period,
    amountCents: amount,
    stallCount,
    monthlyPricePerStallCents: price || rental.monthlyPricePerStallCents,
    createdAt: text(row.createdAt) || text(row.created_at),
  };
}

function parsePayment(value: unknown): StallPayment | null {
  const row = rec(value);
  const amount = cents(row.amountCents ?? row.amount_cents, row.amount);
  if (amount <= 0) return null;
  const paidOn = text(row.paidOn) || text(row.paid_on) || text(row.date);
  return {
    id: text(row.id) || `${paidOn}-${amount}`,
    amountCents: amount,
    paidOn,
    method: methodOf(row.method),
    note: text(row.note) || text(row.memo),
    recordedBy: person(row.recordedBy ?? row.recorded_by, text(row.recordedById) || text(row.recorded_by_id), text(row.recordedByName)),
    recordedAt: text(row.recordedAt) || text(row.recorded_at),
  };
}

export function parseRental(value: unknown): StallRental | null {
  const row = rec(value);
  const id = text(row.id);
  if (!id) return null;
  const stallCount = Math.max(0, Math.round(num(row.stallCount) ?? num(row.stall_count) ?? 0));
  const monthlyPricePerStallCents = cents(
    row.monthlyPricePerStallCents ?? row.monthly_price_per_stall_cents ?? row.pricePerStallCents ?? row.price_per_stall_cents,
    row.monthlyPricePerStall ?? row.pricePerStall ?? row.monthly_price_per_stall,
  );
  const charges = (Array.isArray(row.charges) ? row.charges : [])
    .map((item) => parseCharge(item, { stallCount, monthlyPricePerStallCents }))
    .filter((item): item is StallCharge => !!item)
    .sort((a, b) => b.period.localeCompare(a.period));
  const payments = (Array.isArray(row.payments) ? row.payments : [])
    .map(parsePayment)
    .filter((item): item is StallPayment => !!item)
    .sort((a, b) => (b.paidOn || b.recordedAt).localeCompare(a.paidOn || a.recordedAt));
  const monthly = cents(row.monthlyChargeCents ?? row.monthly_charge_cents, row.monthlyCharge) || monthlyCharge(stallCount, monthlyPricePerStallCents);
  const storedBalance = num(row.balanceCents) ?? num(row.balance_cents);
  const paid = payments.reduce((sum, item) => sum + item.amountCents, 0);
  return {
    id,
    landlord: person(row.landlord, text(row.landlordId) || text(row.landlord_id), text(row.landlordName) || text(row.landlord_name)),
    renter: person(row.renter, text(row.renterId) || text(row.renter_id), text(row.renterName) || text(row.renter_name)),
    stallCount,
    monthlyPricePerStallCents,
    monthlyChargeCents: monthly,
    barnName: text(row.barnName) || text(row.barn_name),
    note: text(row.note) || text(row.notes),
    status: text(row.status) === "ended" ? "ended" : "active",
    balanceCents: storedBalance !== null ? Math.round(storedBalance) : charges.length ? ledgerBalance(charges, payments) : monthly - paid,
    charges,
    payments,
  };
}

export function parseBoard(value: unknown, userId: string, preview = false): StallBoard {
  const row = rec(value);
  const landlord = (Array.isArray(row.asLandlord) ? row.asLandlord : Array.isArray(row.as_landlord) ? row.as_landlord : [])
    .map(parseRental)
    .filter((item): item is StallRental => !!item);
  const renter = (Array.isArray(row.asRenter) ? row.asRenter : Array.isArray(row.as_renter) ? row.as_renter : [])
    .map(parseRental)
    .filter((item): item is StallRental => !!item);
  if (landlord.length || renter.length) return { asLandlord: landlord, asRenter: renter, preview };
  const all = (Array.isArray(row.rentals) ? row.rentals : Array.isArray(value) ? value : [])
    .map(parseRental)
    .filter((item): item is StallRental => !!item);
  return {
    asLandlord: all.filter((item) => item.landlord.id === userId),
    asRenter: all.filter((item) => item.renter.id === userId),
    preview,
  };
}

export function parseRentalPayload(value: unknown): StallRental | null {
  const row = rec(value);
  return parseRental(row.rental ?? value);
}
