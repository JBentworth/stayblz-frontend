import type { PaymentMethod, StallBoard, StallCharge, StallPayment, StallPerson, StallRental } from "./types";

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
  if (typeof value === "string" && value.trim()) return { id: value.trim(), name: fallbackName || "Member" };
  const row = rec(value);
  const id = text(row.id) || text(row.userId) || text(row.user_id) || fallbackId;
  const name = text(row.name) || text(row.displayName) || text(row.display_name) || fallbackName || "Member";
  return { id, name };
}

function methodOf(value: unknown): PaymentMethod {
  const raw = text(value).toLowerCase();
  if (raw === "cash" || raw === "check" || raw === "other") return raw;
  if (raw === "transfer" || raw === "bank_transfer" || raw === "bank transfer") return "transfer";
  return "other";
}

export function monthlyCharge(stallCount: number, priceCents: number): number {
  return Math.max(0, stallCount) * Math.max(0, priceCents);
}

export function ledgerBalance(charges: StallCharge[], payments: StallPayment[]): number {
  const billed = charges.reduce((sum, row) => sum + row.amountCents, 0);
  let paid = 0;
  for (const row of payments) {
    paid += row.direction === "landlord_to_renter" ? -row.amountCents : row.amountCents;
  }
  return billed - paid;
}

function periodOf(row: Record<string, unknown>): string {
  const period = text(row.period) || text(row.month);
  if (/^\d{4}-\d{2}$/.test(period)) return period;
  const start = text(row.periodStart) || text(row.period_start);
  return /^\d{4}-\d{2}/.test(start) ? start.slice(0, 7) : "";
}

function parseCharge(value: unknown, rental: { stallCount: number; monthlyPricePerStallCents: number }): StallCharge | null {
  const row = rec(value);
  const period = periodOf(row);
  if (!period) return null;
  const stallCount = Math.max(0, Math.round(num(row.stallCount) ?? num(row.stall_count) ?? rental.stallCount));
  const price = cents(
    row.priceCentsPerStall ?? row.price_cents_per_stall ?? row.monthlyPricePerStallCents ?? row.monthly_price_per_stall_cents,
    row.pricePerStall ?? row.monthlyPricePerStall,
  );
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
  const direction = text(row.direction) === "landlord_to_renter" ? "landlord_to_renter" : "renter_to_landlord";
  return {
    id: text(row.id) || `${paidOn}-${amount}`,
    amountCents: amount,
    paidOn,
    method: methodOf(row.method),
    direction,
    note: text(row.note) || text(row.memo) || text(row.reference),
    recordedBy: person(row.recordedBy ?? row.recorded_by, text(row.recordedBy) || text(row.recorded_by), text(row.recordedByName)),
    recordedAt: text(row.recordedAt) || text(row.createdAt) || text(row.created_at),
  };
}

export function parseRental(value: unknown, extras: { charges?: unknown; payments?: unknown; totals?: unknown } = {}): StallRental | null {
  const row = rec(value);
  const id = text(row.id);
  if (!id) return null;
  const stallCount = Math.max(0, Math.round(num(row.stallCount) ?? num(row.stall_count) ?? 0));
  const monthlyPricePerStallCents = cents(
    row.priceCentsPerStall ?? row.price_cents_per_stall ?? row.monthlyPricePerStallCents ?? row.monthly_price_per_stall_cents,
    row.pricePerStall ?? row.monthlyPricePerStall ?? row.monthly_price_per_stall,
  );
  const chargeSource = Array.isArray(extras.charges) ? extras.charges : Array.isArray(row.charges) ? row.charges : [];
  const paymentSource = Array.isArray(extras.payments) ? extras.payments : Array.isArray(row.payments) ? row.payments : [];
  const charges = chargeSource
    .map((item) => parseCharge(item, { stallCount, monthlyPricePerStallCents }))
    .filter((item): item is StallCharge => !!item)
    .sort((a, b) => b.period.localeCompare(a.period));
  const payments = paymentSource
    .map(parsePayment)
    .filter((item): item is StallPayment => !!item)
    .sort((a, b) => (b.paidOn || b.recordedAt).localeCompare(a.paidOn || a.recordedAt));
  const monthly =
    cents(row.monthlyAmountCents ?? row.monthly_amount_cents ?? row.monthlyChargeCents ?? row.monthly_charge_cents, row.monthlyAmount ?? row.monthlyCharge) ||
    monthlyCharge(stallCount, monthlyPricePerStallCents);
  const totals = rec(extras.totals ?? row.totals);
  const storedBalance = num(totals.balanceCents) ?? num(totals.balance_cents) ?? num(row.balanceCents) ?? num(row.balance_cents);
  const endOn = text(row.endOn) || text(row.end_on);
  const renterName = text(row.renterName) || text(row.renter_name);
  return {
    id,
    landlord: person(row.landlord, text(row.landlordUserId) || text(row.landlord_user_id) || text(row.landlordId), text(row.landlordName) || text(row.landlord_name)),
    renter: person(row.renter, text(row.renterUserId) || text(row.renter_user_id) || text(row.renterId), renterName),
    stallCount,
    monthlyPricePerStallCents,
    monthlyChargeCents: monthly,
    barnName: text(row.barnName) || text(row.barn_name) || renterName,
    note: text(row.notes) || text(row.note),
    status: endOn ? "ended" : "active",
    balanceCents: storedBalance !== null ? Math.round(storedBalance) : charges.length ? ledgerBalance(charges, payments) : monthly,
    charges,
    payments,
  };
}

export function parseBoard(value: unknown, userId: string): StallBoard {
  const row = rec(value);
  const landlord = (Array.isArray(row.asLandlord) ? row.asLandlord : Array.isArray(row.as_landlord) ? row.as_landlord : [])
    .map((item) => parseRental(item))
    .filter((item): item is StallRental => !!item);
  const renter = (Array.isArray(row.asRenter) ? row.asRenter : Array.isArray(row.as_renter) ? row.as_renter : [])
    .map((item) => parseRental(item))
    .filter((item): item is StallRental => !!item);
  if (landlord.length || renter.length) return { asLandlord: landlord, asRenter: renter };
  const all = (Array.isArray(row.rentals) ? row.rentals : Array.isArray(value) ? value : [])
    .map((item) => parseRental(item))
    .filter((item): item is StallRental => !!item);
  return {
    asLandlord: all.filter((item) => item.landlord.id === userId || rec(item).role === "landlord"),
    asRenter: all.filter((item) => item.renter.id === userId),
  };
}

export function parseRentalPayload(value: unknown): StallRental | null {
  const row = rec(value);
  if (row.rental) return parseRental(row.rental, { charges: row.charges, payments: row.payments, totals: row.totals });
  return parseRental(value);
}
