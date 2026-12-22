/**
 * Nominations calendar client. Every path lives in this file so the backend
 * contract (docs/nominations-api.md) can be matched without hunting through screens.
 *
 * Members only see verified, published rows. The server returns 404 when
 * FEATURE_NOMINATIONS_CALENDAR is not exactly "on", and 404 when the viewer
 * has no tie to a horse. A payment URL is used only when the payload marks it verified.
 */
import { api, apiRaw, apiUpload, ApiError } from "../api";
import { eventKindFrom, type EventKind } from "./format";
import { displayHorseName } from "./horseName";

export { ApiError };

export type WindowFilter = "week" | "month" | "unpaid";
export type PaymentStatus =
  | "unpaid"
  | "planned"
  | "mailed"
  | "paid"
  | "confirmed"
  | "not_applicable"
  | "unknown";
export type NominationStatus =
  | "nominated"
  | "considering"
  | "late_nominated"
  | "supplemented"
  | "withdrawn"
  | "ineligible";

export type ScheduleHorse = { id: string; name: string };

export type HorseOnDeadline = {
  id: string;
  name: string;
  status: "nominated" | "eligible" | "paid" | "mailed";
  expectedFoal?: boolean;
  damName?: string;
  foalYear?: number | null;
};

export type ScheduleItem = {
  horseId: string;
  horseName: string;
  /** Horses on this deadline. A schedule row may have no top-level horseId. */
  expectedFoal: boolean;
  damName: string;
  foalYear: number | null;
  ageBand: string;
  raceId: string;
  raceName: string;
  trackName: string;
  breed: string;
  deadlineId: string;
  label: string;
  eventKind: EventKind;
  dueOn: string | null;
  amountCents: number | null;
  payeeName: string;
  /** Set only when the payee URL is marked verified. */
  paymentUrl: string | null;
  howToPay: string;
  paymentStatus: PaymentStatus;
  /** True when the race is listed from the seed and is not stored. */
  seedOnly: boolean;
  formUrl: string;
  payable: boolean;
  closedLabel: string;
  /** True when the row is one deadline with eligibleHorses, from backend #102. */
  grouped: boolean;
  passed: boolean;
  eligibleHorses: HorseOnDeadline[];
  horseCount: number;
  /** True when at least one horse on this deadline is already nominated or paid. */
  pointed: boolean;
  documentCount: number | null;
};

export type ProfileFix = { horseId: string; field: string; label: string };

export type Suggestion = {
  raceId: string;
  raceName: string;
  trackName: string;
  year: number | null;
  /** Backend eligibility line, such as "2-year-olds · Fillies". */
  summary: string;
  reasons: string[];
  fixes: ProfileFix[];
  seedOnly: boolean;
  formUrl: string;
  payable: boolean;
  closedLabel: string;
};

export type Suggestions = { eligible: Suggestion[]; unclear: Suggestion[]; gaps: ProfileFix[] };

export type DeadlineFact = {
  id: string;
  label: string;
  dueOn: string | null;
  dueNote: string;
  basis: string;
  graceDays: number | null;
  graceNote: string;
  latestPostmarkOn: string | null;
  amountCents: number | null;
  amountNote: string;
  payeeName: string;
  paymentUrl: string | null;
  howToPay: string;
  formUrl: string;
  sourceLabel: string;
  sourceUrl: string;
  lastVerifiedOn: string | null;
  sourceLine: string;
  paymentStatus: PaymentStatus;
  eventKind: EventKind;
  paymentKind: string;
};

export type RaceDeadline = {
  dueOn: string | null;
  label: string;
  kind: EventKind;
  paymentKind: string;
  amountCents: number | null;
  dueNote: string;
};

export type RaceSummary = {
  id: string;
  name: string;
  year: number | null;
  grade: string;
  state: string;
  trackId: string;
  trackName: string;
  trackSlug: string;
  regionIds: string[];
  regionSlugs: string[];
  /** The next open deadline, chosen by the server. Empty when none is open. */
  nextDeadlineId: string;
  nextDueOn: string | null;
  nextLabel: string;
  nextKind: string;
  nextAmountCents: number | null;
  /** Set only when the payload names a breed. An empty string with breedKnown means the race has no breed. */
  breed: string;
  breedKnown: boolean;
  sexes: string[];
  ageMin: number | null;
  ageMax: number | null;
  summary: string;
  eligibilityNote: string;
  trialsText: string;
  finalsText: string;
  raceDateEnd: string | null;
  purseAddedCents: number | null;
  purseEstimatedCents: number | null;
  formUrl: string;
  officialPageUrl: string;
  seedOnly: boolean;
  /** How many of the viewer's horses the server found eligible for this race (GET /races fitsHorseCount). */
  fitsHorseCount: number;
  payable: boolean;
  closedLabel: string;
  distance: string;
  deadlines: RaceDeadline[];
  events: RaceDeadline[];
};

export type TimelineStep = {
  id: string;
  kind: EventKind;
  label: string;
  on: string | null;
  note: string;
};

export type RaceDetail = {
  id: string;
  name: string;
  year: number | null;
  grade: string;
  trackName: string;
  trackSlug: string;
  state: string;
  distance: string;
  eligibilityNote: string;
  trialsText: string;
  finalsText: string;
  raceDateEnd: string | null;
  sexes: string[];
  ageMin: number | null;
  ageMax: number | null;
  summary: string;
  purseAddedCents: number | null;
  purseEstimatedCents: number | null;
  formUrl: string;
  seedOnly: boolean;
  payable: boolean;
  closedLabel: string;
  officialPageUrl: string;
  sourceLabel: string;
  sourceUrl: string;
  lastVerifiedOn: string | null;
  sourceLine: string;
  deadlines: DeadlineFact[];
};

export type HorseNomination = {
  raceId: string;
  raceName: string;
  trackName: string;
  status: NominationStatus;
  deadlines: DeadlineFact[];
};

export type HorseNominations = { canEdit: boolean; nominations: HorseNomination[] };

export type ReminderPrefs = { enabled: boolean; daysBefore: number[]; remindTrainers: boolean };

export type NomDocument = {
  id: string;
  title: string;
  kind: string;
  viewUrl: string;
  downloadUrl: string;
  sourceLabel: string;
  fetchedOn: string | null;
};

export type ExtraReminder = {
  id: string;
  label: string;
  preset: string;
  fireAt: string | null;
  note: string;
};

export type Region = { id: string; slug: string; name: string };
export type Track = { id: string; name: string };

/** A licensed file, or an official social post. `takedown` hides either one. A null photo is initials. */
export type HubPhoto = {
  type?: "file" | "social_embed";
  url?: string;
  platform?: "x" | "instagram" | "facebook";
  postUrl?: string;
  handle?: string;
  credit: string | null;
  creditUrl: string | null;
  licence: string | null;
  takedown: boolean;
};

export type HubRaceDay = {
  date: string;
  name: string | null;
  slug: string | null;
  country: string | null;
  code: string | null;
};

export type HubDeadline = { id: string | null; label: string | null; dueOn: string | null };
export type HubStake = { id: string; name: string; deadlines: HubDeadline[] };

export type HubSeasonHorse = { horse: string; status: string; payment: string };

export type HubSeasonStake = {
  id: string;
  name: string;
  placeholder: boolean;
  sourceRaceId: string;
  formUrl: string;
  payable: boolean;
  closedLabel: string;
  notice: string;
  estimate: { cents: number; basisYear: number; estimated: boolean } | null;
  deadlines: { id: string; label: string; dueOn: string | null; amountCents: number | null }[];
  horses: HubSeasonHorse[];
};

export type HubSeason = { year: number; closed: boolean; stakes: HubSeasonStake[] };

/** One person or desk on a track. Null fields are omitted by the API and stay null here. */
export type HubContact = {
  role: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  fax: string | null;
  address: string | null;
  hours: string | null;
  sourceUrl: string | null;
  lastVerified: string | null;
};

/** Wikipedia article URLs for city, state, and surfaces. Null when that fact was not read. */
export type HubSources = {
  city: string | null;
  state: string | null;
  surfaces: string | null;
};

/** One row from GET /api/nominations/tracks. Null fields stay null. */
export type HubTrackCard = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  surfaces: string[] | null;
  photo: HubPhoto | null;
  nextRaceDays: HubRaceDay[];
};

/** GET /api/nominations/tracks/:id. Link fields are null when the track site had no page. */
export type HubTrack = HubTrackCard & {
  website: string | null;
  racingOffice: string | null;
  horsemen: string | null;
  conditionBook: string | null;
  stallApplication: string | null;
  stakes: string | null;
  association: string | null;
  bookkeeper: string | null;
  phone: string | null;
  sources: HubSources | null;
  upcomingStakes: HubStake[];
  seasons: HubSeason[];
  defaultSeason: number | null;
  lastVerified: string | null;
  /** Empty when an older API omits `contacts`. */
  contacts: HubContact[];
  /** True when an admin upload is covering the seed photo. */
  photoOverride?: boolean;
};

export type NomFilters = {
  states: { state: string; name: string; count: number }[];
  tracks: { id: string; slug: string; name: string; state: string; count: number }[];
  unmapped: { id: string; name: string; year: number | null; missing: string[] }[];
  /** Races with no breed. Null when the API does not report the count. */
  unsetBreed: number | null;
};

export type IneligibleRow = { kind: string; id: string; raceId: string; name: string; reasons: string[] };

export type BulkCounts = { races: number; deadlines: number; documents: number };

export type DraftReport = {
  ready: number;
  attention: number;
  counts: BulkCounts;
  ineligible: IneligibleRow[];
  unmapped: { id: string; name: string; year: number | null; missing: string[] }[];
};

export type BulkResult = {
  dryRun: boolean;
  batchId: string | null;
  counts: BulkCounts;
  alreadyVerified: BulkCounts;
  ineligible: IneligibleRow[];
  alreadyUndone: boolean;
};

export type AdminTrack = { id: string; name: string; slug: string; state: string };

/** Statuses generic race create and edit may send. "published" comes only from the race publish action. */
export type RaceEditStatus = "draft" | "archived" | "cancelled";
/** Statuses generic deadline create and edit may send. "published" comes only from the verify action. */
export type DeadlineEditStatus = "draft" | "superseded" | "cancelled";
/** Verification values generic deadline create and edit may send. "verified" comes only from the verify action. */
export type DeadlineEditVerification = "unverified" | "disputed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AdminRace = {
  id: string;
  name: string;
  year: number | null;
  grade: string;
  trackId: string;
  /** Stored on the race. Empty when nobody has set it; a breed that only the seed file has is left out here. */
  breed: string;
  status: string;
  formUrl: string;
  sourceUrl: string;
  sourceLabel: string;
  lastVerifiedOn: string | null;
  /** From the stakes seed file, not a database row: nothing can be published or edited for it here. */
  seedOnly: boolean;
  /** Columns shown from the seed file because the database row leaves them empty (for example source_url). */
  seedFilled: string[];
};
export type AdminDeadline = {
  id: string;
  raceId: string;
  label: string;
  kind: string;
  dueOn: string | null;
  amountCents: number | null;
  basis: string;
  status: string;
  verification: string;
  formUrl: string;
  sourceUrl: string;
  sourceLabel: string;
  lastVerifiedOn: string | null;
  /** A deadline of a stakes-seed race, not a database row: it can't be verified here. */
  seedOnly: boolean;
};
/** Proof an admin gives when verifying a deadline or publishing a race. */
export type OfficialProof = { officialUrl: string; lastVerifiedOn: string; sourceLabel: string };
/** One row of the nominations change log, newest first. */
export type ChangeLogRow = {
  id: string;
  entity: string;
  entityId: string;
  changedBy: string;
  changedAt: string;
  reason: string;
  name: string;
  /** Columns whose value differs between before and after (bookkeeping columns left out). Empty for a create or delete. */
  fields: string[];
};
/** An earlier bulk verify batch, for exact-batch undo. */
export type VerifyBatch = {
  id: string;
  scope: string;
  createdAt: string;
  undoneAt: string | null;
  counts: { races: number; deadlines: number; documents: number };
};
/** What an undo did, or would do as a dry run. */
export type UndoResult = {
  dryRun: boolean;
  alreadyUndone: boolean;
  counts: { races: number; deadlines: number; documents: number };
  skipped: { entity: string; id: string; reason: string }[];
};
export type AdminPayee = {
  id: string;
  name: string;
  payableTo: string;
  howToPay: string;
  paymentUrl: string;
  paymentUrlVerified: boolean;
  status: string;
};
export type StagingRow = {
  id: string;
  sheetTab: string;
  rowNumber: number | null;
  state: string;
  note: string;
  summary: string;
};
export type Correction = {
  id: string;
  message: string;
  status: string;
  raceName: string;
  deadlineLabel: string;
};

const PAYMENT_STATUS = new Set<PaymentStatus>([
  "unpaid",
  "planned",
  "mailed",
  "paid",
  "confirmed",
  "not_applicable",
  "unknown",
]);
const NOMINATION_STATUS = new Set<NominationStatus>([
  "nominated",
  "considering",
  "late_nominated",
  "supplemented",
  "withdrawn",
  "ineligible",
]);

/** A co-owner's change waiting for another owner (horses with require_approval on). */
export type PendingChange = {
  id: string;
  raceId: string;
  raceName: string;
  raceYear: number | null;
  deadlineId: string | null;
  deadlineLabel: string;
  dueOn: string | null;
  kind: "nomination" | "payment";
  status: string;
  proposedBy: string;
  mine: boolean;
  canAccept: boolean;
  createdAt: string;
};

/** A save that waits for another owner answers 202 with pending: true and changes nothing yet. */
/** seedOnly: the race is only in the seed file, so nothing was saved (the server answers 200 with the official form). */
export type SaveResult = { pending: boolean; seedOnly: boolean };

/** Fired after any member write that can change My Schedule. scheduleCache.ts listens; api.ts can't import it (cycle). */
export const NOMINATIONS_CHANGED = "stayblz:nominations-changed";

function saveResult(body: unknown): SaveResult {
  const raw = bag(body);
  const result = { pending: raw.pending === true, seedOnly: raw.seedOnly === true || raw.seed_only === true };
  if (!result.seedOnly && typeof window !== "undefined") window.dispatchEvent(new Event(NOMINATIONS_CHANGED));
  return result;
}

function pendingChange(item: unknown): PendingChange {
  const row = bag(item);
  const by = bag(row.proposedBy);
  return {
    id: str(row.id),
    raceId: str(row.raceId),
    raceName: str(row.raceName) || "This race",
    raceYear: num(row.raceYear),
    deadlineId: str(row.deadlineId) || null,
    deadlineLabel: str(row.deadlineLabel),
    dueOn: str(row.dueOn) || null,
    kind: row.kind === "payment" ? "payment" : "nomination",
    status: str(bag(row.payload).status),
    proposedBy: str(by.name) || "A co-owner",
    mine: row.mine === true,
    canAccept: row.canAccept === true,
    createdAt: str(row.createdAt),
  };
}

function bag(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function pick(raw: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null && raw[key] !== "") return raw[key];
  }
  return undefined;
}
function httpUrl(value: string): string {
  return /^https?:\/\//i.test(value) ? value : "";
}

/** A payee link opens only when this payload says the URL is verified. */
export function verifiedPaymentUrl(raw: Record<string, unknown>, payee: Record<string, unknown> = {}): string | null {
  const source = { ...payee, ...raw };
  const explicit = httpUrl(str(pick(source, ["verifiedPaymentUrl", "verified_payment_url"])));
  if (explicit) return explicit;
  const url = httpUrl(str(pick(source, ["paymentUrl", "payment_url", "payUrl", "pay_url"])));
  if (!url) return null;
  const flag = pick(source, ["paymentUrlVerified", "payment_url_verified", "payUrlVerified", "pay_url_verified"]);
  // The schedule sends paymentUrl only after the server has checked the payee.
  // A deadline also sends paymentUrlVerified, and false means the link stays hidden.
  if (flag === false) return null;
  return url;
}

function paymentStatus(value: unknown): PaymentStatus {
  const text = str(value) as PaymentStatus;
  return PAYMENT_STATUS.has(text) ? text : "unpaid";
}

function payeeOf(raw: Record<string, unknown>): { name: string; url: string | null; howToPay: string } {
  const payee = bag(pick(raw, ["payee"]));
  const name =
    str(pick(raw, ["payeeName", "payee_name", "payableTo", "payable_to"])) ||
    str(pick(payee, ["name", "payableTo", "payable_to"]));
  return {
    name,
    url: verifiedPaymentUrl(raw, payee),
    howToPay: str(pick(raw, ["howToPay", "how_to_pay"])) || str(pick(payee, ["howToPay", "how_to_pay", "notes"])),
  };
}

function provenanceOf(raw: Record<string, unknown>) {
  const prov = bag(raw.provenance);
  return {
    sourceLabel: str(pick(raw, ["sourceLabel", "source_label"])) || str(prov.sourceLabel),
    sourceUrl: httpUrl(str(pick(raw, ["sourceUrl", "source_url"])) || str(prov.sourceUrl)),
    lastVerifiedOn: str(pick(raw, ["lastVerifiedOn", "last_verified_on"])) || str(prov.lastVerifiedOn) || null,
    line: str(prov.line),
  };
}

function deadlineFact(value: unknown): DeadlineFact {
  const raw = bag(value);
  const pay = payeeOf(raw);
  const source = provenanceOf(raw);
  return {
    id: str(pick(raw, ["id", "deadlineId", "deadline_id"])),
    label: str(pick(raw, ["label", "name"])) || "Payment",
    dueOn: (() => {
      const value = str(pick(raw, ["dueOn", "due_on", "on", "date"]));
      const day = /^(\d{4}-\d{2}-\d{2})/.exec(value);
      return day ? day[1] : value || null;
    })(),
    dueNote: str(pick(raw, ["dueNote", "due_note"])),
    basis: str(pick(raw, ["basis", "deadlineBasis", "deadline_basis"])),
    graceDays: num(pick(raw, ["graceDays", "postmarkGraceDays", "postmark_grace_days"])),
    graceNote: str(pick(raw, ["graceNote", "postmarkGraceNote", "postmark_grace_note"])),
    latestPostmarkOn: str(pick(raw, ["latestPostmarkOn", "latest_postmark_on"])) || null,
    amountCents: num(pick(raw, ["amountCents", "amount_cents"])),
    amountNote: str(pick(raw, ["amountNote", "amount_note"])),
    payeeName: pay.name,
    paymentUrl: pay.url,
    howToPay: pay.howToPay,
    formUrl: httpUrl(str(pick(raw, ["formUrl", "form_url"]))),
    sourceLabel: source.sourceLabel,
    sourceUrl: source.sourceUrl,
    lastVerifiedOn: source.lastVerifiedOn,
    sourceLine: source.line,
    paymentStatus: paymentStatus(pick(raw, ["paymentStatus", "payment_status", "paidStatus"])),
    eventKind: eventKindFrom(pick(raw, ["kind", "eventKind", "event_kind"]), pick(raw, ["type", "eventType", "event_type"])),
    paymentKind: str(raw.kind),
  };
}

function eligibleHorsesOf(raw: Record<string, unknown>): ScheduleHorse[] {
  const horses: ScheduleHorse[] = [];
  for (const item of list(pick(raw, ["eligibleHorses", "eligible_horses"]))) {
    const row = bag(item);
    const id = str(row.id) || str(pick(row, ["horseId", "horse_id"]));
    if (!id) continue;
    horses.push({
      id,
      name: displayHorseName(str(row.name) || str(pick(row, ["horseName", "horse_name"])), {
        damName: str(pick(row, ["damName", "dam_name", "dam"])),
        foalYear: num(pick(row, ["foalYear", "foal_year"])),
        expectedFoal: row.expectedFoal === true || row.expected_foal === true,
      }),
    });
  }
  return horses;
}

/** One entry per horse that has an id. An empty id is skipped so a path never contains //. */
export function scheduleHorses(item: Pick<ScheduleItem, "horseId" | "horseName" | "eligibleHorses">): ScheduleHorse[] {
  const listed = item.eligibleHorses.filter((horse) => horse.id.trim());
  if (listed.length) return listed;
  const id = item.horseId.trim();
  return id ? [{ id, name: item.horseName }] : [];
}

function routeId(value: string): string | null {
  const text = value.trim();
  if (!text || text.includes("/") || text.includes("?")) return null;
  return encodeURIComponent(text);
}

function scheduleItem(value: unknown): ScheduleItem {
  const raw = bag(value);
  const horse = bag(pick(raw, ["horse"]));
  const race = bag(pick(raw, ["race"]));
  const deadline = bag(pick(raw, ["deadline"]));
  const flat = { ...horse, ...race, ...deadline, ...raw };
  const kind = str(pick(flat, ["horseKind", "horse_kind", "ageBand", "age_band"]));
  const expected =
    flat.expectedFoal === true || flat.expected_foal === true || kind === "expected_foal" || kind === "expected";
  const pay = payeeOf(flat);
  const fact = deadlineFact(flat);
  const rawPay = pick(flat, ["paymentStatus", "payment_status", "paidStatus"]);
  const payMissing = rawPay == null || rawPay === "";
  const eligibleHorses = eligibleHorsesOf(raw);
  const horseName = displayHorseName(
    str(pick(flat, ["horseName", "horse_name"])) ||
      str(horse.name) ||
      eligibleHorses.map((item) => item.name).filter(Boolean).join(", "),
    {
      damName: str(pick(flat, ["damName", "dam_name", "dam"])),
      foalYear: num(pick(flat, ["foalYear", "foal_year"])),
      expectedFoal: expected,
    },
  );
  return {
    horseId: str(pick(flat, ["horseId", "horse_id"])) || str(horse.id),
    horseName,
    expectedFoal: expected,
    damName: str(pick(flat, ["damName", "dam_name", "dam"])),
    foalYear: num(pick(flat, ["foalYear", "foal_year"])),
    ageBand: kind === "expected_foal" || kind === "expected" ? "" : kind,
    raceId: str(pick(flat, ["raceId", "race_id"])) || str(race.id),
    raceName: str(pick(flat, ["raceName", "race_name"])) || str(race.name),
    deadlineId: fact.id,
    label: fact.label,
    eventKind: fact.eventKind,
    dueOn: fact.dueOn,
    amountCents: fact.amountCents,
    payeeName: pay.name,
    paymentUrl: pay.url,
    howToPay: pay.howToPay,
    paymentStatus: fact.eventKind !== "deadline" && payMissing ? "not_applicable" : paymentStatus(rawPay),
    seedOnly: flat.seedOnly === true || flat.seed_only === true || race.seedOnly === true || race.seed_only === true,
    formUrl: httpUrl(str(pick(flat, ["formUrl", "form_url"])) || str(pick(race, ["formUrl", "form_url"]))),
    payable: flat.payable !== false && race.payable !== false,
    closedLabel: str(flat.closedLabel) || str(race.closedLabel),
    trackName: str(pick(race, ["trackName", "track_name"])) || str(pick(flat, ["trackName", "track_name"])),
    breed: breedOf(race) || breedOf(flat),
    grouped: Array.isArray(raw.eligibleHorses) || Array.isArray(raw.eligible_horses),
    passed: str(raw.status) === "passed" || raw.passed === true,
    eligibleHorses: list(pick(raw, ["eligibleHorses", "eligible_horses"])).map(horseMark).filter((item): item is HorseOnDeadline => !!item),
    horseCount: num(pick(raw, ["count"])) ?? list(pick(raw, ["eligibleHorses", "eligible_horses"])).length,
    pointed: raw.pointed === true || list(pick(raw, ["eligibleHorses", "eligible_horses"])).some((item) => {
      const status = str(pick(bag(item), ["status", "nominationStatus", "nomination_status"])).toLowerCase();
      return status === "nominated" || status === "paid" || status === "mailed" || status === "late_nominated" || status === "supplemented";
    }),
    documentCount: num(pick(raw, ["documentCount", "document_count"])),
  };
}

function horseMark(value: unknown): HorseOnDeadline | null {
  const raw = bag(value);
  const id = str(pick(raw, ["id", "horseId", "horse_id"]));
  const name = str(pick(raw, ["name", "horseName", "horse_name"]));
  if (!id) return null;
  const status = str(pick(raw, ["status", "nominationStatus", "nomination_status"])).toLowerCase();
  const paid = status === "paid" || status === "confirmed" || raw.paid === true;
  const mailed = !paid && status === "mailed";
  const nominated =
    paid ||
    mailed ||
    status === "nominated" ||
    status === "late_nominated" ||
    status === "considering" ||
    status === "supplemented" ||
    raw.nominated === true ||
    raw.pointed === true;
  const mark = paid ? "paid" : mailed ? "mailed" : nominated ? "nominated" : "eligible";
  const foalYear = num(pick(raw, ["foalYear", "foal_year"]));
  const expectedFoal = raw.expectedFoal === true || raw.expected_foal === true;
  const damName = str(pick(raw, ["damName", "dam_name", "dam"]));
  return {
    id,
    name: displayHorseName(name, { damName, foalYear, expectedFoal }),
    status: mark,
    expectedFoal,
    damName,
    foalYear,
  };
}

function breedOf(raw: Record<string, unknown>): string {
  const value = str(pick(raw, ["breed", "eligibilityBreed", "eligibility_breed"])) || str(bag(raw.eligibility).breed);
  return value === "quarter_horse" || value === "thoroughbred" ? value : "";
}

function rows(body: unknown, keys: string[]): unknown[] {
  const raw = bag(body);
  for (const key of keys) {
    if (Array.isArray(raw[key])) return raw[key] as unknown[];
  }
  return Array.isArray(body) ? body : [];
}

function fixesOf(raw: Record<string, unknown>, fallbackHorseId: string): ProfileFix[] {
  const many = list(pick(raw, ["fixes", "missingFields", "missing_fields"]));
  const one = pick(raw, ["fix", "missing"]);
  const source = many.length ? many : one ? [one] : [];
  return source
    .map((item) => {
      const row = bag(item);
      const field = str(pick(row, ["field", "profileField", "profile_field"]));
      const label = str(pick(row, ["label", "action"]));
      const horseId = str(pick(row, ["horseId", "horse_id"])) || fallbackHorseId;
      return field && label && horseId ? { field, label, horseId } : null;
    })
    .filter((item): item is ProfileFix => item !== null);
}

function suggestion(value: unknown, fallbackHorseId: string): Suggestion {
  const raw = bag(value);
  const race = bag(pick(raw, ["race"]));
  const reasons = list(pick(raw, ["reasons", "reason"]))
    .map((item) => (typeof item === "string" ? item.trim() : str(bag(item).text)))
    .filter(Boolean);
  const single = str(pick(raw, ["reason"]));
  return {
    raceId: str(pick(raw, ["raceId", "race_id"])) || str(race.id),
    raceName: str(pick(raw, ["raceName", "race_name", "name"])) || str(race.name),
    trackName: str(pick(raw, ["trackName", "track_name"])) || str(bag(pick(raw, ["track"])).name),
    year: num(pick(raw, ["year"])),
    summary: str(pick(raw, ["summary", "eligibilitySummary", "eligibility_summary"])),
    reasons: reasons.length ? reasons : single ? [single] : [],
    fixes: fixesOf(raw, fallbackHorseId),
    seedOnly: raw.seedOnly === true || raw.seed_only === true,
    formUrl: httpUrl(str(pick(raw, ["formUrl", "form_url"]))),
    payable: raw.payable !== false,
    closedLabel: str(raw.closedLabel),
  };
}

function parseSuggestions(body: unknown, horseId: string): Suggestions {
  const raw = bag(body);
  const root = bag(raw.suggestions ?? raw);
  const eligible = list(pick(root, ["eligible", "matches", "clear"]));
  const unclear = list(pick(root, ["unclear", "eligibilityUnclear", "eligibility_unclear"]));
  const named = "eligible" in root || "eligible" in raw;
  const fallback = !named && !eligible.length && !unclear.length ? rows(body, ["suggestions", "races", "items"]) : [];
  const gapRows = list(pick(root, ["gaps", "missing"])).concat(list(pick(raw, ["gaps", "missing"])));
  return {
    eligible: (eligible.length ? eligible : fallback).map((item) => suggestion(item, horseId)),
    unclear: unclear.map((item) => suggestion(item, horseId)),
    gaps: fixesOf({ fixes: gapRows }, horseId),
  };
}

export type CalendarEntry = {
  id: string;
  kind: EventKind;
  date: string;
  raceId: string;
  raceName: string;
  trackName: string;
  label: string;
};

export type RaceCalendar = { races: RaceSummary[]; items: CalendarEntry[] | null; total: number | null };

function calendarEntry(value: unknown): CalendarEntry | null {
  const raw = bag(value);
  const raceId = str(pick(raw, ["raceId", "race_id"]));
  const date = str(pick(raw, ["date", "dueOn", "due_on"]));
  if (!raceId || !date) return null;
  return {
    id: str(raw.id) || `${raceId}-${date}-${str(raw.label)}`,
    kind: eventKindFrom(pick(raw, ["kind", "eventKind", "event_kind"]), pick(raw, ["type", "eventType", "event_type"])),
    date: date.slice(0, 10),
    raceId,
    raceName: str(pick(raw, ["raceName", "race_name", "name"])),
    trackName: str(pick(raw, ["trackName", "track_name"])),
    label: str(pick(raw, ["label", "name"])) || "Deadline",
  };
}

function raceCalendar(body: unknown): RaceCalendar {
  const raw = bag(body);
  const raceRows = Array.isArray(raw.races) ? raw.races : Array.isArray(body) ? (body as unknown[]) : rows(body, ["races"]);
  const total = num(raw.total);
  return {
    races: raceRows.map(raceSummary),
    items: Array.isArray(raw.items) ? raw.items.map(calendarEntry).filter((item): item is CalendarEntry => !!item) : null,
    total,
  };
}

function raceSummary(value: unknown): RaceSummary {
  const raw = bag(value);
  const track = bag(pick(raw, ["track"]));
  const dated = (items: unknown[]): RaceDeadline[] =>
    items.map((item) => {
      const row = bag(item);
      const kind = eventKindFrom(pick(row, ["kind", "eventKind", "event_kind"]), pick(row, ["type", "eventType", "event_type"]));
      return {
        dueOn: str(pick(row, ["dueOn", "due_on", "on", "date"])) || null,
        label: str(pick(row, ["label", "name"])) || "Payment",
        kind,
        paymentKind: str(pick(row, ["kind", "paymentKind", "payment_kind"])),
        amountCents: num(pick(row, ["amountCents", "amount_cents"])),
        dueNote: str(pick(row, ["dueNote", "due_note"])),
      };
    });
  const deadlines = dated(list(pick(raw, ["deadlines"])));
  const events = dated(list(pick(raw, ["events"])));
  const regionRows = list(pick(raw, ["regions"])).map(bag);
  const regionIds = list(pick(raw, ["regionIds", "region_ids"])).map((item) => str(item)).filter(Boolean);
  const regionSlugs = regionRows.map((item) => str(item.slug)).filter(Boolean);
  const next = bag(pick(raw, ["nextDeadline", "next_deadline"]));
  const statedAmount = num(pick(raw, ["nextAmountCents", "next_amount_cents"]));
  return {
    id: str(raw.id),
    name: str(raw.name),
    year: num(raw.year),
    grade: str(raw.grade),
    state: str(raw.state) || str(track.state),
    trackId: str(pick(raw, ["trackId", "track_id"])) || str(track.id),
    trackName: str(pick(raw, ["trackName", "track_name"])) || str(track.name),
    trackSlug: str(track.slug),
    regionIds: regionIds.length ? regionIds : regionRows.map((item) => str(item.id)).filter(Boolean),
    regionSlugs,
    nextDeadlineId: str(next.id),
    nextDueOn: str(pick(raw, ["nextDueOn", "next_due_on"])) || str(pick(next, ["dueOn", "due_on"])) || deadlines.find((item) => item.dueOn)?.dueOn || null,
    nextLabel: str(pick(raw, ["nextLabel", "next_label"])) || str(next.label) || deadlines[0]?.label || "",
    nextKind: str(next.kind),
    nextAmountCents: statedAmount ?? num(pick(next, ["amountCents", "amount_cents"])),
    ...breedFacts(raw),
    sexes: sexesOf(raw),
    ageMin: num(pick(eligibilityOf(raw), ["ageMin", "age_min"])) ?? num(bag(raw.age).min),
    ageMax: num(pick(eligibilityOf(raw), ["ageMax", "age_max"])) ?? num(bag(raw.age).max),
    summary: str(pick(raw, ["summary", "eligibilitySummary", "eligibility_summary"])) || str(pick(eligibilityOf(raw), ["summary"])),
    eligibilityNote: str(pick(raw, ["eligibilityNote", "eligibility_note"])),
    trialsText: str(pick(raw, ["trialsText", "trials_text"])),
    finalsText: str(pick(raw, ["finalsText", "finals_text"])),
    raceDateEnd: str(pick(raw, ["raceDateEnd", "race_date_end"])) || null,
    purseAddedCents: listedPurse(raw).added,
    purseEstimatedCents: listedPurse(raw).estimated,
    formUrl: httpUrl(str(pick(raw, ["formUrl", "form_url"]))),
    officialPageUrl: httpUrl(str(pick(raw, ["officialPageUrl", "official_page_url"]))),
    seedOnly: raw.seedOnly === true || raw.seed_only === true,
    fitsHorseCount: Math.max(0, num(pick(raw, ["fitsHorseCount", "fits_horse_count"])) ?? 0),
    payable: raw.payable !== false,
    closedLabel: str(raw.closedLabel),
    distance: str(raw.distance),
    deadlines,
    events,
  };
}

function eligibilityOf(raw: Record<string, unknown>): Record<string, unknown> {
  return bag(pick(raw, ["eligibility"]));
}

function breedFacts(raw: Record<string, unknown>): { breed: string; breedKnown: boolean } {
  const eligibility = eligibilityOf(raw);
  const known = "breed" in eligibility || "eligibilityBreed" in raw || "eligibility_breed" in raw;
  const value = str(eligibility.breed) || str(pick(raw, ["eligibilityBreed", "eligibility_breed", "breed"]));
  if (value === "quarter_horse" || value === "thoroughbred") return { breed: value, breedKnown: true };
  if (known) return { breed: "", breedKnown: true };
  return { breed: "", breedKnown: false };
}

function sexesOf(raw: Record<string, unknown>): string[] {
  const eligibility = eligibilityOf(raw);
  return list(pick(eligibility, ["sexes"]))
    .concat(list(pick(raw, ["sex", "eligibilitySexes", "eligibility_sexes"])))
    .map((item) => str(item))
    .filter(Boolean);
}

/** Backend #98 sends one `purseCents` (added, otherwise estimated). Specific fields still win. */
function listedPurse(raw: Record<string, unknown>): { added: number | null; estimated: number | null } {
  const added = num(pick(raw, ["purseAddedCents", "purse_added_cents"]));
  const estimated = num(pick(raw, ["purseEstimatedCents", "purse_estimated_cents"]));
  const combined = num(pick(raw, ["purseCents", "purse_cents"]));
  if (added == null && estimated == null && combined != null) return { added: combined, estimated: null };
  return { added, estimated };
}

function raceDetail(value: unknown): RaceDetail {
  const raw = bag(value);
  const race = bag(raw.race && typeof raw.race === "object" ? raw.race : raw);
  const track = bag(pick(race, ["track"]));
  const source = provenanceOf(race);
  const deadlines = list(race.deadlines).length ? list(race.deadlines) : list(raw.deadlines);
  return {
    id: str(race.id),
    name: str(race.name),
    year: num(race.year),
    grade: str(race.grade),
    trackName: str(pick(race, ["trackName", "track_name"])) || str(track.name),
    trackSlug: str(track.slug) || str(pick(race, ["trackSlug", "track_slug"])),
    state: str(race.state) || str(track.state),
    distance: str(race.distance),
    eligibilityNote: str(pick(race, ["eligibilityNote", "eligibility_note"])),
    trialsText: str(pick(race, ["trialsText", "trials_text"])),
    finalsText: str(pick(race, ["finalsText", "finals_text"])),
    raceDateEnd: str(pick(race, ["raceDateEnd", "race_date_end"])) || null,
    sexes: sexesOf(race),
    ageMin: num(pick(eligibilityOf(race), ["ageMin", "age_min"])),
    ageMax: num(pick(eligibilityOf(race), ["ageMax", "age_max"])),
    summary: str(pick(race, ["summary", "eligibilitySummary", "eligibility_summary"])) || str(pick(eligibilityOf(race), ["summary"])),
    purseAddedCents: listedPurse(race).added,
    purseEstimatedCents: listedPurse(race).estimated,
    formUrl: httpUrl(str(pick(race, ["formUrl", "form_url"]))),
    seedOnly: race.seedOnly === true || race.seed_only === true,
    payable: race.payable !== false,
    closedLabel: str(race.closedLabel),
    officialPageUrl: httpUrl(str(pick(race, ["officialPageUrl", "official_page_url"]))),
    sourceLabel: source.sourceLabel,
    sourceUrl: source.sourceUrl,
    lastVerifiedOn: source.lastVerifiedOn,
    sourceLine: source.line,
    deadlines: deadlines.map(deadlineFact),
  };
}

function horseNominations(body: unknown): HorseNominations {
  const raw = bag(body);
  const canEdit = raw.canEdit !== false && raw.can_edit !== false;
  const nominations = rows(body, ["nominations", "items"]).map((item) => {
    const row = bag(item);
    const race = bag(pick(row, ["race"]));
    const status = str(pick(row, ["status"])) as NominationStatus;
    return {
      raceId: str(pick(row, ["raceId", "race_id"])) || str(race.id),
      raceName: str(pick(row, ["raceName", "race_name", "name"])) || str(race.name),
      trackName: str(pick(row, ["trackName", "track_name"])) || str(bag(pick(row, ["track"])).name),
      status: NOMINATION_STATUS.has(status) ? status : "nominated",
      deadlines: list(pick(row, ["deadlines"])).map(deadlineFact),
    };
  });
  return { canEdit, nominations };
}

function orNull(value: unknown): string | null {
  const text = str(value);
  return text || null;
}

function orUrl(value: unknown): string | null {
  const text = str(value);
  if (httpUrl(text)) return text;
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  return null;
}

function hubSurfaces(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const items = value.map((item) => str(item)).filter(Boolean);
  return items.length ? items : null;
}

function hubPhoto(value: unknown): HubPhoto | null {
  if (value == null) return null;
  const raw = bag(value);
  const takedown = raw.takedown === true;
  if (raw.type === "social_embed") {
    const postUrl = orUrl(raw.postUrl);
    const platform = raw.platform === "x" || raw.platform === "instagram" || raw.platform === "facebook" ? raw.platform : null;
    const handle = str(raw.handle).replace(/^@/, "");
    if (!postUrl || !platform || !/^[A-Za-z0-9._]+$/.test(handle)) return null;
    return {
      type: "social_embed",
      platform,
      postUrl,
      handle,
      credit: orNull(raw.credit),
      creditUrl: orUrl(raw.creditUrl) ?? postUrl,
      licence: null,
      takedown,
    };
  }
  const url = orUrl(raw.url);
  if (!url) return null;
  return {
    type: "file",
    url,
    credit: orNull(raw.credit),
    creditUrl: orUrl(raw.creditUrl),
    licence: orNull(raw.licence),
    takedown,
  };
}

function hubRaceDay(value: unknown): HubRaceDay | null {
  const raw = bag(value);
  const date = orNull(raw.date);
  if (!date) return null;
  return { date, name: orNull(raw.name), slug: orNull(raw.slug), country: orNull(raw.country), code: orNull(raw.code) };
}

function hubSources(value: unknown): HubSources | null {
  if (value == null) return null;
  const raw = bag(value);
  const sources = { city: orUrl(raw.city), state: orUrl(raw.state), surfaces: orUrl(raw.surfaces) };
  return sources.city || sources.state || sources.surfaces ? sources : null;
}

function hubStake(value: unknown): HubStake | null {
  const raw = bag(value);
  const id = str(raw.id);
  const name = orNull(raw.name);
  const deadlines = list(raw.deadlines)
    .map((item) => {
      const row = bag(item);
      const deadline: HubDeadline = { id: orNull(row.id), label: orNull(row.label), dueOn: orNull(row.dueOn) };
      return deadline.id || deadline.label || deadline.dueOn ? deadline : null;
    })
    .filter((item): item is HubDeadline => !!item);
  if (!id && !name) return null;
  return { id, name: name || "", deadlines };
}

function hubCard(value: unknown): HubTrackCard | null {
  const raw = bag(value);
  const id = str(raw.id);
  const name = orNull(raw.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    city: orNull(raw.city),
    state: orNull(raw.state),
    surfaces: hubSurfaces(raw.surfaces),
    photo: hubPhoto(raw.photo),
    nextRaceDays: list(raw.nextRaceDays).map(hubRaceDay).filter((item): item is HubRaceDay => !!item),
  };
}

function hubContact(value: unknown): HubContact | null {
  const raw = bag(value);
  const contact: HubContact = {
    role: orNull(raw.role) ?? "",
    name: orNull(raw.name),
    phone: orNull(raw.phone),
    email: orNull(raw.email),
    fax: orNull(raw.fax),
    address: orNull(raw.address),
    hours: orNull(raw.hours),
    sourceUrl: orUrl(raw.sourceUrl),
    lastVerified: orNull(raw.lastVerified),
  };
  const shown = contact.name || contact.phone || contact.email || contact.fax || contact.address || contact.hours;
  return shown ? contact : null;
}

function hubContacts(value: unknown): HubContact[] {
  if (!Array.isArray(value)) return [];
  return value.map(hubContact).filter((item): item is HubContact => !!item);
}

function hubSeason(value: unknown): HubSeason | null {
  const raw = bag(value);
  const year = num(raw.year);
  if (year == null) return null;
  const stakes = list(raw.stakes).map((item) => {
    const row = bag(item);
    const name = str(row.name);
    if (!name) return null;
    const estimate = bag(row.estimate);
    const cents = num(estimate.cents);
    const basisYear = num(estimate.basisYear);
    return {
      id: str(row.id) || name,
      name,
      placeholder: row.placeholder === true,
      sourceRaceId: str(row.sourceRaceId) || str(row.id),
      formUrl: httpUrl(str(row.formUrl)),
      payable: row.payable === true,
      closedLabel: str(row.closedLabel),
      notice: str(row.notice),
      estimate: cents != null && basisYear != null ? { cents, basisYear, estimated: estimate.estimated !== false } : null,
      deadlines: list(row.deadlines).map((deadline) => {
        const fact = bag(deadline);
        return { id: str(fact.id), label: str(fact.label), dueOn: str(fact.dueOn) || null, amountCents: num(fact.amountCents) };
      }),
      horses: list(row.horses).map((horse) => {
        const mark = bag(horse);
        return { horse: str(mark.horse), status: str(mark.status), payment: str(mark.payment) };
      }).filter((horse) => horse.horse),
    };
  }).filter((item): item is HubSeasonStake => !!item);
  return { year, closed: raw.closed === true, stakes };
}

function hubDetail(value: unknown): HubTrack | null {
  const card = hubCard(value);
  if (!card) return null;
  const raw = bag(value);
  return {
    ...card,
    website: orUrl(raw.website),
    racingOffice: orUrl(raw.racingOffice),
    horsemen: orUrl(raw.horsemen),
    conditionBook: orUrl(raw.conditionBook),
    stallApplication: orUrl(raw.stallApplication),
    stakes: orUrl(raw.stakes),
    association: orUrl(raw.association),
    bookkeeper: orUrl(raw.bookkeeper),
    phone: orNull(raw.phone),
    sources: hubSources(raw.sources),
    upcomingStakes: list(raw.upcomingStakes).map(hubStake).filter((item): item is HubStake => !!item && !!item.name),
    seasons: list(raw.seasons).map(hubSeason).filter((item): item is HubSeason => !!item),
    defaultSeason: num(raw.defaultSeason),
    lastVerified: orNull(raw.lastVerified),
    contacts: hubContacts(raw.contacts),
    photoOverride: raw.photoOverride === true,
  };
}

export const nominationsApi = {
  mySchedule: (window: WindowFilter, signal?: AbortSignal) =>
    api
      .get<unknown>(`/api/nominations/my-schedule?window=${window}`, { signal, timeoutMs: 8_000 })
      .then((body) => rows(body, ["items", "schedule", "deadlines"]).map(scheduleItem)),

  /** Every future deadline for this member, one request, no window. */
  scheduleBrowse: () =>
    api
      .get<unknown>("/api/nominations/my-schedule", { timeoutMs: 8_000 })
      .then((body) => rows(body, ["items", "schedule", "deadlines"]).map(scheduleItem)),

  /** Whole calendar month. One row per race deadline, including dates that already passed. */
  scheduleMonth: (month: string) =>
    api
      .get<unknown>(`/api/nominations/my-schedule?month=${encodeURIComponent(month)}`)
      .then((body) => rows(body, ["items", "schedule", "deadlines"]).map(scheduleItem)),

  horseSchedule: (horseId: string) =>
    api
      .get<unknown>(`/api/nominations/horses/${horseId}/schedule`)
      .then((body) => rows(body, ["items", "schedule", "deadlines"]).map(scheduleItem)),

  suggestions: (horseId: string) =>
    api.get<unknown>(`/api/nominations/horses/${horseId}/suggestions`).then((body) => parseSuggestions(body, horseId)),

  horseNominations: (horseId: string) =>
    api.get<unknown>(`/api/nominations/horses/${horseId}/nominations`).then(horseNominations),

  /** pending: true when a co-owner's change waits for another owner. Nothing is saved yet. */
  setNomination: (horseId: string, raceId: string, status: NominationStatus) =>
    api.put<unknown>(`/api/nominations/horses/${horseId}/nominations/${raceId}`, { status }).then(saveResult),

  /** pending: true when a co-owner's change waits for another owner. Nothing is saved yet. */
  markPaid: (horseId: string, deadlineId: string, status: "paid" | "mailed" = "paid") =>
    api.put<unknown>(`/api/nominations/horses/${horseId}/payments/${deadlineId}`, { status }).then(saveResult),

  /** Pending co-owner changes on a horse. Owners only: a trainer gets 403. */
  horseChanges: (horseId: string) =>
    api.get<unknown>(`/api/nominations/horses/${horseId}/changes`).then((body) => rows(body, ["changes"]).map(pendingChange)),

  /** Accept (another owner) or decline (another owner, or the proposer withdrawing it). */
  answerChange: (horseId: string, changeId: string, accept: boolean) =>
    api.post<unknown>(`/api/nominations/horses/${horseId}/changes/${changeId}/${accept ? "accept" : "decline"}`, {}).then((body) => {
      if (accept && typeof window !== "undefined") window.dispatchEvent(new Event(NOMINATIONS_CHANGED));
      return body;
    }),

  regions: () =>
    api.get<unknown>("/api/nominations/regions").then((body) =>
      rows(body, ["regions", "items"]).map((item) => {
        const row = bag(item);
        return { id: str(row.id) || str(row.slug), slug: str(row.slug) || str(row.id), name: str(row.name) };
      }),
    ),

  tracks: () =>
    api.get<unknown>("/api/nominations/tracks").then((body) =>
      rows(body, ["tracks", "items"]).map((item) => {
        const row = bag(item);
        return { id: str(row.id), name: str(row.name) };
      }),
    ),

  /** Hub directory. Same path as the calendar list; the API switches the body when nominationsHub is on. */
  hubTracks: (q = "") => {
    const suffix = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "?q=";
    return api.get<unknown>(`/api/nominations/tracks${suffix}`).then((body) =>
      rows(body, ["tracks", "items"]).map(hubCard).filter((item): item is HubTrackCard => !!item),
    );
  },

  uploadTrackPhoto: (id: string, file: Blob, type: string, credit: string, source: string) =>
    apiUpload<{ ok: boolean; photo: HubPhoto; photoOverride: boolean }>(
      `/api/nominations/tracks/${encodeURIComponent(id)}/photo`,
      file,
      {
        "Content-Type": type,
        "X-Photo-Credit": encodeURIComponent(credit),
        "X-Photo-Source": source,
      },
    ),

  removeTrackPhoto: (id: string) => api.delete<{ ok: boolean }>(`/api/nominations/tracks/${encodeURIComponent(id)}/photo`),

  hubTrack: (id: string) => {
    const key = id.trim();
    if (!key || key.includes("/") || key.includes("?")) return Promise.reject(new ApiError(404, "That track was not found."));
    return api.get<unknown>(`/api/nominations/tracks/${encodeURIComponent(key)}`).then((body) => {
      const track = hubDetail(bag(body).track ?? body);
      if (!track) throw new ApiError(404, "That track was not found.");
      return track;
    });
  },

  races: (filter: { region?: string; track?: string; q?: string; state?: string; breed?: string; limit?: number; offset?: number; month?: string } = {}) => {
    const query = new URLSearchParams();
    if (filter.region) query.set("region", filter.region);
    if (filter.track) query.set("track", filter.track);
    if (filter.q) query.set("q", filter.q);
    if (filter.state) query.set("state", filter.state);
    if (filter.breed) query.set("breed", filter.breed);
    if (typeof filter.limit === "number" && Number.isFinite(filter.limit)) query.set("limit", String(Math.trunc(filter.limit)));
    if (typeof filter.offset === "number" && Number.isFinite(filter.offset)) query.set("offset", String(Math.max(0, Math.trunc(filter.offset))));
    if (filter.month && /^\d{4}-\d{2}$/.test(filter.month)) query.set("month", filter.month);
    const suffix = query.toString() ? `?${query}` : "";
    return api.get<unknown>(`/api/nominations/races${suffix}`).then(raceCalendar);
  },

  filters: (breed?: string) => {
    const suffix = breed ? `?breed=${encodeURIComponent(breed)}` : "";
    return api.get<unknown>(`/api/nominations/filters${suffix}`).then(nomFilters).catch((reason) => {
      if (reason instanceof ApiError && (reason.status === 404 || reason.status === 501 || reason.status === 503)) {
        return { states: [], tracks: [], unmapped: [], unsetBreed: null } satisfies NomFilters;
      }
      throw reason;
    });
  },

  race: (id: string) => api.get<unknown>(`/api/nominations/races/${id}`).then(raceDetail),
  raceTimeline: (id: string) => quietList(`/api/nominations/races/${id}/timeline`, timelineList),

  raceDocuments: (raceId: string) => {
    const race = routeId(raceId);
    if (!race) return Promise.resolve([]);
    return quietList(`/api/nominations/races/${race}/documents`, documentList);
  },
  saveRaceDocument: (raceId: string, input: { file?: File; sourceUrl?: string; title?: string }) =>
    postDocument(`/api/admin/nominations/races/${raceId}/documents`, input, "nomination_form"),
  deleteRaceDocument: (raceId: string, id: string) =>
    api.delete(`/api/admin/nominations/races/${raceId}/documents/${id}`),

  horseDocuments: (horseId: string, raceId: string) => {
    const horse = routeId(horseId);
    const race = routeId(raceId);
    if (!horse || !race) return Promise.resolve([]);
    return quietList(`/api/nominations/horses/${horse}/nominations/${race}/documents`, documentList);
  },
  saveHorseDocument: (horseId: string, raceId: string, file: File, kind: "filled_form" | "receipt" | "check_photo" = "filled_form") => {
    const horse = routeId(horseId);
    const race = routeId(raceId);
    if (!horse || !race) return Promise.reject(new ApiError(400, "Choose a horse before saving a copy."));
    return postDocument(`/api/nominations/horses/${horse}/nominations/${race}/documents`, { file, title: file.name }, kind);
  },
  deleteHorseDocument: (horseId: string, raceId: string, id: string) => {
    const horse = routeId(horseId);
    const race = routeId(raceId);
    const doc = routeId(id);
    if (!horse || !race || !doc) return Promise.reject(new ApiError(400, "That copy couldn't be removed."));
    return api.delete(`/api/nominations/horses/${horse}/nominations/${race}/documents/${doc}`);
  },

  deadlineReminders: (horseId: string, deadlineId: string) => {
    const horse = routeId(horseId);
    const deadline = routeId(deadlineId);
    if (!horse || !deadline) return Promise.resolve([]);
    return quietList(`/api/nominations/horses/${horse}/deadlines/${deadline}/reminders`, reminderList);
  },
  seasonReminder: (horseId: string, raceId: string, daysFromNow: 14 | 7 | 1) => {
    const horse = routeId(horseId);
    const race = routeId(raceId);
    if (!horse || !race) return Promise.reject(new ApiError(400, "Choose a horse before adding a reminder."));
    return api.post(`/api/nominations/horses/${horse}/races/${race}/season-reminder`, { daysFromNow });
  },
  addReminder: (horseId: string, deadlineId: string, input: { daysBefore?: 14 | 7 | 1; remindAt?: string; note?: string }) => {
    const horse = routeId(horseId);
    const deadline = routeId(deadlineId);
    if (!horse || !deadline) return Promise.reject(new ApiError(400, "Choose a horse before adding a reminder."));
    return api.post<unknown>(`/api/nominations/horses/${horse}/deadlines/${deadline}/reminders`, input).then((body) => {
      const raw = bag(body);
      const saved = extraReminder(raw.reminder ?? raw);
      if (!saved) throw new ApiError(500, "The reminder couldn't be saved.");
      return saved;
    });
  },
  deleteReminder: (horseId: string, deadlineId: string, id: string) => {
    const horse = routeId(horseId);
    const deadline = routeId(deadlineId);
    const reminder = routeId(id);
    if (!horse || !deadline || !reminder) return Promise.reject(new ApiError(400, "That reminder couldn't be removed."));
    return api.delete(`/api/nominations/horses/${horse}/deadlines/${deadline}/reminders/${reminder}`);
  },

  reminders: () =>
    api.get<unknown>("/api/nominations/reminders").then((body) => {
      const raw = bag(bag(body).prefs ?? body);
      const days = list(pick(raw, ["daysBefore", "days_before"]))
        .map((item) => num(item))
        .filter((item): item is number => item === 14 || item === 7 || item === 2 || item === 1 || item === 0);
      return {
        enabled: raw.enabled !== false,
        daysBefore: days.length ? [...new Set(days)].sort((a, b) => b - a) : [14, 7, 1],
        remindTrainers: raw.remindTrainers === true || raw.remind_trainers === true,
      } satisfies ReminderPrefs;
    }),

  saveReminders: (prefs: ReminderPrefs) =>
    api.put<unknown>("/api/nominations/reminders", {
      enabled: prefs.enabled,
      daysBefore: (prefs.daysBefore.filter((day) => day === 14 || day === 7 || day === 2 || day === 1 || day === 0).length
        ? [...new Set(prefs.daysBefore.filter((day) => day === 14 || day === 7 || day === 2 || day === 1 || day === 0))].sort((a, b) => b - a)
        : [14, 7, 1]),
      remindTrainers: prefs.remindTrainers,
      timezone: "America/Denver",
    }),

  suggestCorrection: (input: { raceId?: string; deadlineId?: string; message: string }) =>
    api.post<unknown>("/api/nominations/corrections", input),

  adminRaces: (filter?: { status?: string; q?: string }) => {
    const query = new URLSearchParams();
    if (filter?.status) query.set("status", filter.status);
    if (filter?.q) query.set("q", filter.q);
    const suffix = query.toString() ? `?${query}` : "";
    return api.get<unknown>(`/api/admin/nominations/races${suffix}`).then((body) => rows(body, ["races", "items"]).map(adminRace));
  },
  adminTracks: () => api.get<unknown>("/api/admin/nominations/tracks").then((body) => rows(body, ["tracks", "items"]).map(adminTrack)),
  drafts: () => api.get<unknown>("/api/admin/nominations/drafts").then(draftReport),
  /** Dry run only. The server refuses a real bulk verify (409 bulk_verify_disabled), so the type only allows dryRun: true. */
  verifyBulk: (input: { scope: "all_drafts"; dryRun: true }) =>
    api.post<unknown>("/api/admin/nominations/verify-bulk", { scope: input.scope, dryRun: true }).then(bulkResult),
  /** Undo one earlier bulk batch by its exact id (the batch list in Review drafts). Rows changed since are skipped. */
  unverifyBulk: (input: { batchId: string; dryRun: boolean }) =>
    UUID.test(input.batchId)
      ? api.post<unknown>("/api/admin/nominations/unverify-bulk", { batchId: input.batchId, dryRun: input.dryRun }).then(undoResult)
      : Promise.reject(new ApiError(400, "Choose the exact batch to undo.", "invalid")),
  /** Generic save makes drafts only. Publishing goes through the race publish action (Races, Publish). */
  saveRace: (input: Omit<Partial<AdminRace>, "status"> & { name: string; status?: RaceEditStatus }, id?: string) =>
    id
      ? api.patch<unknown>(`/api/admin/nominations/races/${id}`, input)
      : api.post<unknown>("/api/admin/nominations/races", input),

  adminDeadlines: (raceId?: string) =>
    api
      .get<unknown>(`/api/admin/nominations/deadlines${raceId ? `?raceId=${encodeURIComponent(raceId)}` : ""}`)
      .then((body) => rows(body, ["deadlines", "items"]).map(adminDeadline)),
  /** Generic save can't verify or publish. That goes through the deadline verify action (or staging verify). */
  saveDeadline: (
    input: Omit<Partial<AdminDeadline>, "status" | "verification"> & {
      raceId: string;
      label: string;
      status?: DeadlineEditStatus;
      verification?: DeadlineEditVerification;
    },
    id?: string,
  ) =>
    id
      ? api.patch<unknown>(`/api/admin/nominations/deadlines/${id}`, input)
      : api.post<unknown>("/api/admin/nominations/deadlines", input),

  adminPayees: () => api.get<unknown>("/api/admin/nominations/payees").then((body) => rows(body, ["payees", "items"]).map(adminPayee)),
  savePayee: (input: Partial<AdminPayee> & { name: string; officialUrl?: string; lastVerifiedOn?: string }, id?: string) =>
    id
      ? api.patch<unknown>(`/api/admin/nominations/payees/${id}`, input)
      : api.post<unknown>("/api/admin/nominations/payees", input),

  importCsv: (csv: string, sheetTab: string) =>
    api.post<unknown>("/api/admin/nominations/import", { csv, sheetTab }).then((body) => {
      const raw = bag(body);
      if (typeof raw.imported === "number") return { imported: raw.imported, rows: [] as StagingRow[] };
      const rows = stagingList(body);
      return { imported: rows.length, rows };
    }),

  staging: () => api.get<unknown>("/api/admin/nominations/staging").then(stagingList),

  /** Verify one stored deadline against its official source. publish: true also shows it to members. */
  verifyDeadline: (id: string, proof: OfficialProof, publish: boolean) =>
    api.post<unknown>(`/api/admin/nominations/deadlines/${id}/verify`, { ...proof, publish }),

  /** Publish a race: needs its own official link and date, its breed, and a verified, published deadline. */
  publishRace: (id: string, proof: OfficialProof & { eligibilityBreed: string }) => api.post<unknown>(`/api/admin/nominations/races/${id}/publish`, proof),

  /** Take a published race offline (back to draft). Its deadlines keep their verification. */
  unpublishRace: (id: string, reason: string) => api.post<unknown>(`/api/admin/nominations/races/${id}/unpublish`, { reason }),

  /** The nominations change log, newest first (at most 100 rows). */
  changeLog: (entity = "") =>
    api
      .get<unknown>(`/api/admin/nominations/changes${entity ? `?entity=${encodeURIComponent(entity)}` : ""}`)
      .then((body) => rows(body, ["changes"]).map(changeLogRow)),

  /** Recent bulk verify batches, newest first. Behind NOMINATIONS_BULK_VERIFY. */
  verifyBatches: () => api.get<unknown>("/api/admin/nominations/verify-batches").then((body) => rows(body, ["batches"]).map(verifyBatch)),

  verifyStaging: (id: string, input: { officialUrl: string; lastVerifiedOn: string; sourceLabel: string }) =>
    api.post<{ deadline?: { raceId?: string; race_id?: string }; raceId?: string; published?: boolean; publishProblem?: string | null }>(
      `/api/admin/nominations/staging/${id}/verify`,
      { ...input, publish: true },
    ),

  corrections: () => api.get<unknown>("/api/admin/nominations/corrections").then((body) => rows(body, ["corrections", "items"]).map(correction)),
  decideCorrection: (id: string, status: "applied" | "declined") =>
    api.post<unknown>(`/api/admin/nominations/corrections/${id}`, { status }),
};

function nomDocument(value: unknown): NomDocument | null {
  const raw = bag(value);
  const id = str(raw.id);
  if (!id) return null;
  const viewUrl = str(pick(raw, ["viewUrl", "view_url", "url", "fileUrl", "file_url"]));
  return {
    id,
    title: str(pick(raw, ["title", "name"])) || "Document",
    kind: str(raw.kind) || "official_form",
    viewUrl,
    downloadUrl: str(pick(raw, ["downloadUrl", "download_url"])) || viewUrl,
    sourceLabel: str(pick(raw, ["sourceLabel", "source_label", "source"])),
    fetchedOn: (str(pick(raw, ["fetchedOn", "fetched_on", "fetchedAt", "fetched_at", "uploadedAt", "uploaded_at"])) || "").slice(0, 10) || null,
  };
}

function documentList(body: unknown): NomDocument[] {
  return rows(body, ["documents", "items", "rows"]).map(nomDocument).filter((item): item is NomDocument => !!item);
}

function extraReminder(value: unknown): ExtraReminder | null {
  const raw = bag(value);
  const id = str(raw.id) || str(pick(raw, ["reminderId", "reminder_id"]));
  if (!id) return null;
  const fireAt = str(pick(raw, ["remindAt", "remind_at", "fireAt", "fire_at", "at"])) || null;
  const days = num(pick(raw, ["daysBefore", "days_before"]));
  const note = str(raw.note);
  const label =
    str(raw.label) ||
    (days === 14 ? "14 days before" : days === 7 ? "7 days before" : days === 1 ? "1 day before" : "") ||
    (fireAt ? fireAt.slice(0, 16).replace("T", " ") : "") ||
    note ||
    "Reminder";
  return { id, label, preset: days ? String(days) : "", fireAt, note };
}

function reminderList(body: unknown): ExtraReminder[] {
  return rows(body, ["reminders", "items", "rows"]).map(extraReminder).filter((item): item is ExtraReminder => !!item);
}

function timelineList(body: unknown): TimelineStep[] {
  return rows(body, ["timeline", "steps", "events", "items"]).map((item) => {
    const raw = bag(item);
    const kind = eventKindFrom(pick(raw, ["kind", "eventKind", "event_kind"]), pick(raw, ["type", "eventType", "event_type"]));
    return {
      id: str(raw.id) || `${kind}-${str(pick(raw, ["on", "dueOn", "due_on", "date"]))}`,
      kind,
      label: str(pick(raw, ["label", "name", "title"])) || "Step",
      on: str(pick(raw, ["on", "dueOn", "due_on", "date"])) || null,
      note: str(pick(raw, ["note", "notes"])),
    };
  });
}

async function quietList<T>(path: string, parse: (body: unknown) => T[]): Promise<T[]> {
  try {
    return parse(await api.get<unknown>(path));
  } catch (reason) {
    if (reason instanceof ApiError && (reason.status === 404 || reason.status === 501 || reason.status === 503)) return [];
    throw reason;
  }
}

async function postDocument(path: string, input: { file?: File; sourceUrl?: string; title?: string }, kind: string): Promise<NomDocument> {
  const file = input.file;
  const title = input.title || file?.name || "Document";
  const payload = file
    ? await (async () => {
        const query = new URLSearchParams({ title, kind });
        const res = await apiRaw(`${path}?${query}`, {
          method: "POST",
          body: file,
          headers: { "Content-Type": file.type || "application/octet-stream" },
        });
        return res.json();
      })()
    : await api.post<unknown>(path, { fetchFromUrl: input.sourceUrl, title, kind });
  const raw = bag(payload);
  const saved = nomDocument(raw.document ?? raw);
  if (!saved) throw new ApiError(500, "The document couldn't be saved.");
  return saved;
}

function countTrio(value: unknown): BulkCounts {
  const raw = bag(value);
  return {
    races: num(raw.races) ?? 0,
    deadlines: num(raw.deadlines) ?? 0,
    documents: num(raw.documents) ?? 0,
  };
}

function ineligibleRow(value: unknown): IneligibleRow | null {
  const raw = bag(value);
  const id = str(raw.id);
  const name = str(raw.name);
  if (!id && !name) return null;
  const reasons = list(raw.reasons).map((item) => str(item)).filter(Boolean);
  return {
    kind: str(raw.kind) || "race",
    id,
    raceId: str(pick(raw, ["raceId", "race_id"])) || id,
    name: name || "Draft",
    reasons,
  };
}

function unmappedRows(value: unknown): DraftReport["unmapped"] {
  return list(value)
    .map((item) => {
      const row = bag(item);
      return {
        id: str(row.id),
        name: str(row.name) || "Race",
        year: num(row.year),
        missing: list(row.missing).map((part) => str(part)).filter(Boolean),
      };
    })
    .filter((item) => item.id);
}

function nomFilters(body: unknown): NomFilters {
  const raw = bag(body);
  return {
    states: list(raw.states)
      .map((item) => {
        const row = bag(item);
        const state = str(row.state).toUpperCase();
        return { state, name: str(row.name) || state, count: num(row.count) ?? 0 };
      })
      .filter((item) => /^[A-Z]{2}$/.test(item.state)),
    tracks: list(raw.tracks)
      .map((item) => {
        const row = bag(item);
        return {
          id: str(row.id),
          slug: str(row.slug),
          name: str(row.name) || "Track",
          state: str(row.state).toUpperCase(),
          count: num(row.count) ?? 0,
        };
      })
      .filter((item) => item.id || item.slug),
    unmapped: unmappedRows(raw.unmapped),
    unsetBreed: num(pick(raw, ["unsetBreed", "unset_breed", "missingBreed", "missing_breed"])),
  };
}

function draftReport(body: unknown): DraftReport {
  const raw = bag(body);
  const counts = countTrio(raw.counts);
  return {
    ready: num(raw.ready) ?? counts.races,
    attention: num(raw.attention) ?? 0,
    counts,
    ineligible: list(raw.ineligible).map(ineligibleRow).filter((item): item is IneligibleRow => !!item),
    unmapped: unmappedRows(raw.unmapped),
  };
}

function bulkResult(body: unknown): BulkResult {
  const raw = bag(body);
  const id = str(pick(raw, ["batchId", "batch_id"]));
  return {
    dryRun: raw.dryRun === true || raw.dry_run === true,
    batchId: id || null,
    counts: countTrio(raw.counts),
    alreadyVerified: countTrio(pick(raw, ["alreadyVerified", "already_verified"])),
    ineligible: list(raw.ineligible).map(ineligibleRow).filter((item): item is IneligibleRow => !!item),
    alreadyUndone: raw.alreadyUndone === true || raw.already_undone === true,
  };
}

function adminTrack(value: unknown): AdminTrack {
  const raw = bag(value);
  return {
    id: str(raw.id),
    name: str(raw.name) || "Track",
    slug: str(raw.slug),
    state: str(raw.state).toUpperCase(),
  };
}

function adminRace(value: unknown): AdminRace {
  const raw = bag(value);
  const seedFilled = Array.isArray(raw.seedFilled) ? raw.seedFilled.filter((item): item is string => typeof item === "string") : [];
  return {
    id: str(raw.id),
    name: str(raw.name),
    year: num(raw.year),
    grade: str(raw.grade),
    trackId: str(pick(raw, ["trackId", "track_id"])),
    breed: seedFilled.includes("eligibility_breed") ? "" : str(raw.eligibilityBreed),
    status: str(raw.status) || "draft",
    formUrl: str(pick(raw, ["formUrl", "form_url"])),
    sourceUrl: str(pick(raw, ["sourceUrl", "source_url"])),
    sourceLabel: str(pick(raw, ["sourceLabel", "source_label"])),
    lastVerifiedOn: str(pick(raw, ["lastVerifiedOn", "last_verified_on"])).slice(0, 10) || null,
    seedOnly: raw.seedOnly === true,
    seedFilled,
  };
}
function adminDeadline(value: unknown): AdminDeadline {
  const raw = bag(value);
  return {
    id: str(raw.id),
    raceId: str(pick(raw, ["raceId", "race_id"])),
    label: str(raw.label),
    kind: str(raw.kind) || "sustaining",
    dueOn: str(pick(raw, ["dueOn", "due_on"])) || null,
    amountCents: num(pick(raw, ["amountCents", "amount_cents"])),
    basis: str(pick(raw, ["basis", "deadlineBasis", "deadline_basis"])) || "unknown",
    status: str(raw.status) || "draft",
    verification: str(raw.verification) || "unverified",
    formUrl: str(pick(raw, ["formUrl", "form_url"])),
    sourceUrl: str(pick(raw, ["sourceUrl", "source_url"])),
    sourceLabel: str(pick(raw, ["sourceLabel", "source_label"])),
    lastVerifiedOn: str(pick(raw, ["lastVerifiedOn", "last_verified_on"])).slice(0, 10) || null,
    seedOnly: raw.seedOnly === true,
  };
}
function countsOf(value: unknown) {
  const raw = bag(value);
  return { races: num(raw.races) ?? 0, deadlines: num(raw.deadlines) ?? 0, documents: num(raw.documents) ?? 0 };
}
function changeLogRow(value: unknown): ChangeLogRow {
  const raw = bag(value);
  const after = bag(raw.after);
  const before = bag(raw.before);
  return {
    id: str(raw.id),
    entity: str(raw.entity),
    entityId: str(raw.entityId),
    changedBy: str(raw.changedBy),
    changedAt: str(raw.changedAt),
    reason: str(raw.reason),
    name: str(after.name) || str(after.label) || str(before.name) || str(before.label),
    fields: changedFields(before, after),
  };
}

const LOG_NOISE = new Set(["id", "created_at", "created_by", "updated_at", "verified_at", "verified_by"]);
function changedFields(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  if (!Object.keys(before).length || !Object.keys(after).length) return [];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !LOG_NOISE.has(key) && JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null))
    .sort();
}
function verifyBatch(value: unknown): VerifyBatch {
  const raw = bag(value);
  return {
    id: str(raw.id),
    scope: str(raw.scope),
    createdAt: str(raw.createdAt),
    undoneAt: str(raw.undoneAt) || null,
    counts: countsOf(raw.counts),
  };
}
function undoResult(body: unknown): UndoResult {
  const raw = bag(body);
  return {
    dryRun: raw.dryRun === true,
    alreadyUndone: raw.alreadyUndone === true,
    counts: countsOf(raw.counts),
    skipped: list(raw.skipped).map((item) => {
      const row = bag(item);
      return { entity: str(row.entity), id: str(row.id), reason: str(row.reason) };
    }),
  };
}
function adminPayee(value: unknown): AdminPayee {
  const raw = bag(value);
  const flag = pick(raw, ["paymentUrlVerified", "payment_url_verified"]);
  return {
    id: str(raw.id),
    name: str(raw.name),
    payableTo: str(pick(raw, ["payableTo", "payable_to"])),
    howToPay: str(pick(raw, ["howToPay", "how_to_pay", "notes"])),
    paymentUrl: str(pick(raw, ["paymentUrl", "payment_url", "payUrl", "pay_url"])),
    paymentUrlVerified: flag === true || str(raw.status) === "verified",
    status: str(raw.status) || "draft",
  };
}
function stagingList(body: unknown): StagingRow[] {
  return rows(body, ["rows", "staging", "items"]).map((item) => {
    const raw = bag(item);
    return {
      id: str(raw.id),
      sheetTab: str(pick(raw, ["sheetTab", "sheet_tab"])),
      rowNumber: num(pick(raw, ["rowNumber", "row_number"])),
      state: str(raw.state) || "new",
      note: str(raw.note),
      summary: str(pick(raw, ["summary", "label"])) || str(bag(raw.normalized).race_name) || str(bag(raw.normalized).name) || "Lead row",
    };
  });
}
function correction(value: unknown): Correction {
  const raw = bag(value);
  return {
    id: str(raw.id),
    message: str(raw.message),
    status: str(raw.status) || "open",
    raceName: str(pick(raw, ["raceName", "race_name"])),
    deadlineLabel: str(pick(raw, ["deadlineLabel", "deadline_label", "label"])),
  };
}
