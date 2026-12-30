import { API_BASE } from "../api";
import { fmtDay } from "../appTime";
import { carryingLabel, parseCarrying, type FoalingCarrying } from "./foalingRecipRules";
import { barnClientsFrom, type BarnClient } from "./service";

export const FOALING_LOCATION_DEFAULT = "Wyoming Ranch";
export const FOALING_RATE_CHIPS = [2500, 3000, 3500, 4500] as const;

export type FoalingStay = {
  id: string;
  stableId: string;
  memberHorseId: string;
  reproMareId: string | null;
  locationName: string;
  billingClientId: string | null;
  arrivedOn: string;
  departedOn: string | null;
  dayRateCents: number;
  billedThrough: string | null;
  settleFloor: string | null;
  notes: string;
  active: boolean;
  unbilledDays: number;
  unbilledBoardCents: number;
  unbilledFrom: string | null;
  unbilledThrough: string | null;
  horseName: string;
  collarNumber: string | null;
  photoUrl: string | null;
  clientName: string;
  isRecip: boolean;
  carryingLabel: string | null;
  carrying: FoalingCarrying | null;
};

export type FoalingCharge = {
  id: string;
  horseId: string | null;
  horseName: string;
  clientId: string | null;
  category: string;
  description: string;
  quantity: number;
  unitCents: number;
  amountCents: number;
  serviceOn: string;
  status: string;
  boardingStayId: string | null;
  createdAt: string;
};

export type FoalingPreset = {
  id: string;
  label: string;
  category: string;
  unitCents: number | null;
  description: string;
  custom: boolean;
};

export type FoalingOverview = {
  stays: FoalingStay[];
  charges: FoalingCharge[];
  presets: FoalingPreset[];
  canSettle: boolean;
  canCheckInRecip: boolean;
};

export type FoalingSettleResult = {
  stay: FoalingStay | null;
  days: number;
};

export type FoalingBillPreview = {
  start: string | null;
  end: string | null;
  days: number;
  cents: number;
};

export const MANY_UNBILLED_DAYS = 45;

export type FoalingBillResult = {
  billed: boolean;
  days: number;
  stay: FoalingStay | null;
  charge: FoalingCharge | null;
};

export type CheckInMare = {
  memberHorseId: string;
  horseName: string;
  collarNumber: string | null;
  clientName: string;
  billingClientId: string | null;
  ownership: "stable" | "client";
  reproMareId: string | null;
  photoUrl: string | null;
};

export const DEFAULT_FOALING_PRESETS: FoalingPreset[] = [
  { id: "foaling_fee", label: "Foaling Fee", category: "breeding", unitCents: 50000, description: "Foaling Fee", custom: false },
  { id: "vet_check", label: "Vet Check / Ultrasound", category: "vet", unitCents: 7500, description: "Vet Check / Ultrasound", custom: false },
  { id: "meds_deslorelin", label: "Meds / Deslorelin", category: "vet", unitCents: 4500, description: "Meds / Deslorelin", custom: false },
  { id: "igg_bloodwork", label: "IgG / Foal Bloodwork", category: "vet", unitCents: 12500, description: "IgG / Foal Bloodwork", custom: false },
  { id: "farrier_trim", label: "Farrier / Trim", category: "farrier", unitCents: 6000, description: "Farrier / Trim", custom: false },
  { id: "plasma_treatment", label: "Plasma / Treatment", category: "vet", unitCents: 25000, description: "Plasma / Treatment", custom: false },
  { id: "custom_service", label: "Custom Service", category: "other", unitCents: null, description: "", custom: true },
];

const CATEGORY_LABEL: Record<string, string> = {
  breeding: "Breeding",
  vet: "Vet",
  farrier: "Farrier",
  board: "Board",
  supplies: "Supplies",
  transport: "Transport",
  other: "Other",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asTextOrNull(value: unknown): string | null {
  const text = asText(value);
  return text ? text : null;
}

function asInt(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : fallback;
  }
  return fallback;
}

function asDay(value: unknown): string {
  const text = asText(value);
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
}

function asDayOrNull(value: unknown): string | null {
  const day = asDay(value);
  return day || null;
}

export function photoSrc(url: string | null | undefined): string | null {
  const text = asText(url);
  if (!text) return null;
  if (/^https?:\/\//i.test(text) || text.startsWith("blob:") || text.startsWith("data:")) return text;
  return `${API_BASE}${text.startsWith("/") ? text : `/${text}`}`;
}

export function foalingMoney(cents: number): string {
  const dollars = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(dollars);
}

export function dollarsToCents(value: string): number | null {
  const trimmed = value.trim().replace(/[$,]/g, "");
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function centsToDollarInput(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return "";
  return (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? (category ? category.replace(/_/g, " ") : "Charge");
}

export function chargeStatusLabel(status: string): "Unbilled" | "Invoiced" | string {
  const key = status.trim().toLowerCase();
  if (!key || key === "unbilled" || key === "pending") return "Unbilled";
  if (key === "invoiced" || key === "billed" || key === "paid") return "Invoiced";
  return status;
}

export function unbilledPillLabel(stay: Pick<FoalingStay, "unbilledDays" | "unbilledBoardCents">, money: (cents: number) => string): string {
  if (stay.unbilledDays <= 0) return "Up to date";
  const days = stay.unbilledDays === 1 ? "1 unbilled day" : `${stay.unbilledDays} unbilled days`;
  return `${days} (${money(stay.unbilledBoardCents)})`;
}

export function billThroughToast(days: number, cents: number, money: (value: number) => string): string {
  if (days <= 0) return "This mare is already billed through today.";
  const dayWord = days === 1 ? "1 day" : `${days} days`;
  return `Added ${dayWord} (${money(cents)}) to Barn Office billing`;
}

export function departToast(name: string, billed: boolean, days: number, cents: number, money: (value: number) => string): string {
  if (billed && days > 0) return `${name} is checked out. Added ${days === 1 ? "1 day" : `${days} days`} (${money(cents)}) to Barn Office billing.`;
  return `${name} is checked out.`;
}

export function addFoalingDays(day: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return "";
  return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3] + days)).toISOString().slice(0, 10);
}

export function inclusiveFoalingDays(start: string | null | undefined, end: string | null | undefined): number {
  if (!start || !end || end < start) return 0;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

export function endOfLastMonth(today: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!match) return "";
  return new Date(Date.UTC(+match[1], +match[2] - 1, 0)).toISOString().slice(0, 10);
}

export function endOfThisMonth(today: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!match) return "";
  return new Date(Date.UTC(+match[1], +match[2], 0)).toISOString().slice(0, 10);
}

export function settleLatestDate(today: string): string {
  return addFoalingDays(today, 366);
}

export function settleEarliestDate(stay: Pick<FoalingStay, "arrivedOn" | "settleFloor">): string {
  if (stay.settleFloor && stay.settleFloor > stay.arrivedOn) return stay.settleFloor;
  return stay.arrivedOn;
}

export function firstUnbilledDay(stay: Pick<FoalingStay, "arrivedOn" | "billedThrough">): string {
  return stay.billedThrough ? addFoalingDays(stay.billedThrough, 1) : stay.arrivedOn;
}

export function foalingDayShort(day: string): string {
  return fmtDay(day, { month: "short", day: "numeric" }) || day;
}

export function foalingDayRange(start: string, end: string): string {
  if (start === end) return foalingDayShort(start);
  return `${foalingDayShort(start)} – ${foalingDayShort(end)}`;
}

export function leftoverAfterPaidThrough(
  stay: Pick<FoalingStay, "arrivedOn" | "dayRateCents">,
  throughDate: string | null,
  today: string,
): FoalingBillPreview {
  const start = throughDate ? addFoalingDays(throughDate, 1) : stay.arrivedOn;
  const days = inclusiveFoalingDays(start, today);
  return { start: days ? start : null, end: days ? today : null, days, cents: days * stay.dayRateCents };
}

export function billPreviewThrough(
  stay: Pick<FoalingStay, "arrivedOn" | "billedThrough" | "dayRateCents" | "departedOn">,
  throughDate: string,
  today: string,
): FoalingBillPreview {
  const start = firstUnbilledDay(stay);
  const cap = stay.departedOn && stay.departedOn < today ? stay.departedOn : today;
  const end = throughDate < cap ? throughDate : cap;
  const days = inclusiveFoalingDays(start, end);
  return { start: days ? start : null, end: days ? end : null, days, cents: days * stay.dayRateCents };
}

export function settleDateError(
  stay: Pick<FoalingStay, "arrivedOn" | "settleFloor">,
  throughDate: string | null,
  today: string,
): string {
  if (throughDate == null) {
    return stay.settleFloor ? "Days already billed in Stayblz can't be cleared." : "";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(throughDate)) return "Pick the date she is paid through.";
  if (throughDate < stay.arrivedOn) return "The paid-through date can't be before she arrived.";
  if (stay.settleFloor && throughDate < stay.settleFloor) {
    return `Days already billed in Stayblz go through ${fmtDay(stay.settleFloor)}.`;
  }
  if (throughDate > settleLatestDate(today)) return "Pick a date within the next year.";
  return "";
}

function leftoverWords(days: number, cents: number, money: (value: number) => string): string {
  if (days <= 0) return "Nothing left to bill.";
  const dayWord = days === 1 ? "1 day" : `${days} days`;
  return `${dayWord} (${money(cents)}) left to bill.`;
}

export function settlePreviewText(
  stay: Pick<FoalingStay, "arrivedOn" | "billedThrough" | "dayRateCents">,
  throughDate: string | null,
  today: string,
  money: (value: number) => string,
): string {
  const leftover = leftoverAfterPaidThrough(stay, throughDate, today);
  const left = leftoverWords(leftover.days, leftover.cents, money);
  if (throughDate == null) return `Paid-through date cleared. ${left} No charge is created.`;
  if (stay.billedThrough && throughDate < stay.billedThrough) {
    return `Paid through moved back to ${foalingDayShort(throughDate)}. ${left} No charge is created.`;
  }
  const from = stay.billedThrough && stay.billedThrough >= stay.arrivedOn ? addFoalingDays(stay.billedThrough, 1) : stay.arrivedOn;
  const markedFrom = from > throughDate ? stay.arrivedOn : from;
  return `${foalingDayRange(markedFrom, throughDate)} marked paid. ${left} No charge is created.`;
}

export function settleToast(throughDate: string | null, leftoverDays: number, leftoverCents: number, money: (value: number) => string): string {
  if (throughDate == null) return `Paid-through date cleared. ${leftoverWords(leftoverDays, leftoverCents, money)}`;
  return `Marked paid through ${fmtDay(throughDate)}. ${leftoverWords(leftoverDays, leftoverCents, money)}`;
}

export function coveredThroughFieldLabel(
  stay: Pick<FoalingStay, "billedThrough" | "settleFloor">,
  canSettle: boolean,
): "Paid through" | "Billed through" | "" {
  if (!stay.billedThrough) return "";
  if (!canSettle || stay.settleFloor === stay.billedThrough) return "Billed through";
  if (!stay.settleFloor || stay.billedThrough > stay.settleFloor) return "Paid through";
  return "Billed through";
}

export function defaultSettleDate(stay: Pick<FoalingStay, "arrivedOn" | "billedThrough" | "settleFloor">, today: string): string {
  const earliest = settleEarliestDate(stay);
  const latest = settleLatestDate(today);
  const lastMonth = endOfLastMonth(today);
  const candidates = [stay.billedThrough, lastMonth, today].filter((day): day is string => !!day);
  for (const day of candidates) {
    if (day >= earliest && day <= latest) return day;
  }
  return earliest <= latest ? earliest : latest;
}

export function settleQuickPicks(
  stay: Pick<FoalingStay, "arrivedOn" | "settleFloor">,
  today: string,
): Array<{ id: string; label: string; date: string }> {
  const earliest = settleEarliestDate(stay);
  const latest = settleLatestDate(today);
  const picks = [
    { id: "last-month", label: "End of last month", date: endOfLastMonth(today) },
    { id: "this-month", label: "End of this month", date: endOfThisMonth(today) },
  ];
  return picks.filter((pick) => pick.date && pick.date >= earliest && pick.date <= latest);
}

export function parseStay(row: unknown): FoalingStay | null {
  const bag = asRecord(row);
  if (!bag || typeof bag.id !== "string") return null;
  if (typeof bag.memberHorseId !== "string" && typeof bag.member_horse_id !== "string") return null;
  const memberHorseId = asText(bag.memberHorseId ?? bag.member_horse_id);
  if (!memberHorseId) return null;
  const departedOn = asDayOrNull(bag.departedOn ?? bag.departed_on);
  const dayRateCents = asInt(bag.dayRateCents ?? bag.day_rate_cents);
  const unbilledDays = asInt(bag.unbilledDays ?? bag.unbilled_days);
  const isRecip = bag.isRecip === true || bag.is_recip === true;
  const carrying = parseCarrying(bag.carrying);
  return {
    id: bag.id,
    stableId: asText(bag.stableId ?? bag.stable_id),
    memberHorseId,
    reproMareId: asTextOrNull(bag.reproMareId ?? bag.repro_mare_id),
    locationName: asText(bag.locationName ?? bag.location_name) || FOALING_LOCATION_DEFAULT,
    billingClientId: asTextOrNull(bag.billingClientId ?? bag.billing_client_id),
    arrivedOn: asDay(bag.arrivedOn ?? bag.arrived_on),
    departedOn,
    dayRateCents,
    billedThrough: asDayOrNull(bag.billedThrough ?? bag.billed_through),
    settleFloor: asDayOrNull(bag.settleFloor ?? bag.settle_floor),
    notes: asText(bag.notes),
    active: bag.active === false ? false : departedOn == null,
    unbilledDays,
    unbilledBoardCents: asInt(bag.unbilledBoardCents ?? bag.unbilled_board_cents, unbilledDays * dayRateCents),
    unbilledFrom: asDayOrNull(bag.unbilledFrom ?? bag.unbilled_from),
    unbilledThrough: asDayOrNull(bag.unbilledThrough ?? bag.unbilled_through),
    horseName: asText(bag.horseName ?? bag.horse_name) || "Mare",
    collarNumber: asTextOrNull(bag.collarNumber ?? bag.collar_number),
    photoUrl: photoSrc(asTextOrNull(bag.photoUrl ?? bag.photo_url)),
    clientName: asText(bag.clientName ?? bag.client_name),
    isRecip,
    carryingLabel: isRecip
      ? asTextOrNull(bag.carryingLabel ?? bag.carrying_label) || carryingLabel(carrying?.sireName, carrying?.donorMareName)
      : null,
    carrying,
  };
}

export function parseCharge(row: unknown): FoalingCharge | null {
  const bag = asRecord(row);
  if (!bag || typeof bag.id !== "string") return null;
  return {
    id: bag.id,
    horseId: asTextOrNull(bag.horseId ?? bag.horse_id),
    horseName: asText(bag.horseName ?? bag.horse_name) || "Mare",
    clientId: asTextOrNull(bag.clientId ?? bag.client_id),
    category: asText(bag.category) || "other",
    description: asText(bag.description) || "Charge",
    quantity: typeof bag.quantity === "number" && Number.isFinite(bag.quantity) ? bag.quantity : asInt(bag.quantity, 1),
    unitCents: asInt(bag.unitCents ?? bag.unit_cents),
    amountCents: asInt(bag.amountCents ?? bag.amount_cents),
    serviceOn: asDay(bag.serviceOn ?? bag.service_on),
    status: asText(bag.status) || "unbilled",
    boardingStayId: asTextOrNull(bag.boardingStayId ?? bag.boarding_stay_id),
    createdAt: asText(bag.createdAt ?? bag.created_at),
  };
}

export function parsePreset(row: unknown): FoalingPreset | null {
  const bag = asRecord(row);
  if (!bag || typeof bag.id !== "string") return null;
  const unit = bag.unitCents ?? bag.unit_cents;
  return {
    id: bag.id,
    label: asText(bag.label) || bag.id,
    category: asText(bag.category) || "other",
    unitCents: unit == null || unit === "" ? null : asInt(unit),
    description: asText(bag.description),
    custom: bag.custom === true || bag.id === "custom_service",
  };
}

export function parseOverview(body: unknown): FoalingOverview {
  const bag = asRecord(body);
  const stays = (Array.isArray(bag?.stays) ? bag.stays : []).map(parseStay).filter((row): row is FoalingStay => !!row);
  const charges = (Array.isArray(bag?.charges) ? bag.charges : []).map(parseCharge).filter((row): row is FoalingCharge => !!row);
  const presets = (Array.isArray(bag?.presets) ? bag.presets : []).map(parsePreset).filter((row): row is FoalingPreset => !!row);
  return {
    stays,
    charges,
    presets: presets.length ? presets : DEFAULT_FOALING_PRESETS,
    canSettle: bag?.canSettle === true,
    canCheckInRecip: bag?.canCheckInRecip === true,
  };
}

export function parseSettleResult(body: unknown): FoalingSettleResult {
  const bag = asRecord(body);
  return {
    stay: parseStay(bag?.stay),
    days: asInt(bag?.days),
  };
}

export function parseBillResult(body: unknown): FoalingBillResult {
  const bag = asRecord(body);
  return {
    billed: bag?.billed === true,
    days: asInt(bag?.days),
    stay: parseStay(bag?.stay),
    charge: parseCharge(bag?.charge),
  };
}

export function parseCharges(body: unknown): FoalingCharge[] {
  const bag = asRecord(body);
  const rows = Array.isArray(bag?.charges) ? bag.charges : Array.isArray(body) ? body : [];
  return rows.map(parseCharge).filter((row): row is FoalingCharge => !!row);
}

export function foalingClientsFrom(body: unknown): BarnClient[] {
  return barnClientsFrom(body);
}

export function collarFromHorse(horse: { saddlecloth?: unknown; collarNumber?: unknown; collar?: unknown } | null | undefined): string | null {
  if (!horse) return null;
  for (const value of [horse.collarNumber, horse.collar, horse.saddlecloth]) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return String(value);
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 40);
  }
  return null;
}

export function activeStays<T extends Pick<FoalingStay, "active" | "departedOn">>(stays: T[]): T[] {
  return stays.filter((stay) => stay.active && !stay.departedOn);
}

export function unbilledBoardTotal(stays: Array<Pick<FoalingStay, "active" | "departedOn" | "unbilledBoardCents">>): number {
  return activeStays(stays).reduce((sum, stay) => sum + Math.max(0, stay.unbilledBoardCents), 0);
}

export function mareInitial(name: string): string {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : "M";
}

export function matchesMareQuery(mare: Pick<CheckInMare, "horseName" | "collarNumber" | "clientName">, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [mare.horseName, mare.collarNumber ?? "", mare.clientName].some((value) => value.toLowerCase().includes(needle));
}

export function sortCheckInMares(mares: CheckInMare[]): CheckInMare[] {
  return [...mares].sort((a, b) => {
    const client = Number(b.ownership === "client") - Number(a.ownership === "client");
    if (client) return client;
    return a.horseName.localeCompare(b.horseName);
  });
}

export function checkInMaresFrom(input: {
  barn: Array<{
    id: string;
    horseName: string;
    sex?: string;
    ownership?: string;
    clientName?: string;
    billingClientId?: string | null;
    saddlecloth?: number;
    photoVersion?: string | null;
  }>;
  mares: Array<{
    id: string;
    memberHorseId: string;
    horseName: string;
    ownership: "stable" | "client";
    clientName: string;
    billingClientId?: string | null;
    reproductiveStatus?: string;
  }>;
  stays: Array<Pick<FoalingStay, "memberHorseId" | "active" | "departedOn">>;
  isMare: (sex: string) => boolean;
  photoFor: (horseId: string, version: string | null | undefined) => string | null;
}): CheckInMare[] {
  const boarded = new Set(activeStays(input.stays).map((stay) => stay.memberHorseId));
  const enrolled = new Map(input.mares.filter((mare) => mare.reproductiveStatus !== "archived").map((mare) => [mare.memberHorseId, mare]));
  const byId = new Map<string, CheckInMare>();

  for (const horse of input.barn) {
    if (boarded.has(horse.id)) continue;
    const mare = enrolled.get(horse.id);
    if (!mare && horse.sex && !input.isMare(horse.sex) && horse.sex.trim().toLowerCase() !== "not recorded") continue;
    byId.set(horse.id, {
      memberHorseId: horse.id,
      horseName: horse.horseName || mare?.horseName || "Mare",
      collarNumber: collarFromHorse(horse),
      clientName: mare?.clientName || horse.clientName || "",
      billingClientId: mare?.billingClientId ?? horse.billingClientId ?? null,
      ownership: mare?.ownership === "client" || horse.ownership === "client" ? "client" : "stable",
      reproMareId: mare?.id ?? null,
      photoUrl: input.photoFor(horse.id, horse.photoVersion),
    });
  }

  for (const mare of enrolled.values()) {
    if (boarded.has(mare.memberHorseId) || byId.has(mare.memberHorseId)) continue;
    byId.set(mare.memberHorseId, {
      memberHorseId: mare.memberHorseId,
      horseName: mare.horseName,
      collarNumber: null,
      clientName: mare.clientName,
      billingClientId: mare.billingClientId ?? null,
      ownership: mare.ownership,
      reproMareId: mare.id,
      photoUrl: null,
    });
  }

  return sortCheckInMares([...byId.values()]);
}
