export type StallPerson = { id: string; name: string };

export type PaymentMethod = "cash" | "check" | "transfer" | "other";

export type StallCharge = {
  id: string;
  period: string;
  amountCents: number;
  stallCount: number;
  monthlyPricePerStallCents: number;
  createdAt: string;
};

export type StallPayment = {
  id: string;
  amountCents: number;
  paidOn: string;
  method: PaymentMethod;
  direction: "renter_to_landlord" | "landlord_to_renter";
  note: string;
  recordedBy: StallPerson;
  recordedAt: string;
};

export type StallRental = {
  id: string;
  landlord: StallPerson;
  renter: StallPerson;
  stallCount: number;
  monthlyPricePerStallCents: number;
  monthlyChargeCents: number;
  barnName: string;
  note: string;
  status: "active" | "ended";
  balanceCents: number;
  charges: StallCharge[];
  payments: StallPayment[];
};

export type StallBoard = {
  asLandlord: StallRental[];
  asRenter: StallRental[];
};

export type CreateRentalInput = {
  renterId: string;
  renterName: string;
  stallCount: number;
  monthlyPricePerStallCents: number;
  barnName: string;
  note: string;
};

export type UpdateRentalInput = {
  stallCount: number;
  monthlyPricePerStallCents: number;
  barnName: string;
  note: string;
};

export type RecordPaymentInput = {
  amountCents: number;
  paidOn: string;
  method: PaymentMethod;
  note: string;
};
