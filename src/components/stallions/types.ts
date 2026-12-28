/** Stayblz Stallions: shapes the API sends (see stayblz-backend migrations/202611220001_stallions.sql). */
export type Pedigree = Record<string, string>;
export type Genetics = Record<string, 0 | 1 | 2>;

export interface MediaRef {
  id: string;
  kind: "photo" | "video";
  poster: boolean;
}
export interface RaceRecord {
  starts?: number;
  wins?: number;
  places?: number;
  shows?: number;
  /** Cents. */
  earnings?: number;
  currency?: string;
}

/** Contact for the farm where a stallion stands. `id` is null when the listing has no farm record. */
export interface FarmContact {
  id: string | null;
  name: string;
  phone: string;
  email: string;
  website: string;
  facebook?: string;
  instagram?: string;
  x?: string;
  youtube?: string;
  location: string;
  region: string;
  claimed: boolean;
}

/**
 * A photo from a public source (not uploaded by an owner). Null when the listing has none.
 * Credit is required wherever this image is shown (CC BY / BY-SA).
 */
export interface StallionPhotoCredit {
  url: string;
  credit: string;
  licenseUrl: string;
  pageUrl: string;
  source: string;
}

/** The signed-in viewer's own claim, when the stallion or farm page includes one. */
export interface MyClaimRef {
  id: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  scope: "farm" | "stallion";
  createdAt: string;
}

/** A directory card. */
export interface StallionCard {
  id: string;
  name: string;
  breed: string;
  /** Quarter Horse split: racing, barrel, performance, or other. Blank until classified. */
  discipline?: string;
  foaled: number | null;
  color: string;
  heightIn: number | null;
  country: string;
  sire: string;
  dam: string;
  damSire: string;
  farm: string;
  location: string;
  region: string;
  seasonYear: number;
  /** Cents; null = private fee. */
  fee: number | null;
  feeCurrency: string;
  feeTerms: string;
  availability: string;
  methods: string[];
  firstSeason: number | null;
  ownerName: string;
  /** Missing means this is a normal owned listing. */
  unclaimed?: boolean;
  listedBy?: "stayblz" | "owner";
  claimPending?: boolean;
  farmContact?: FarmContact | null;
  source?: string;
  sourceUrl?: string;
  sourceUpdatedAt?: string | null;
  /** Public photo. Used only when the stallion has no owner-uploaded picture. Null or missing means none. */
  photo?: StallionPhotoCredit | null;
  /** Directory cover address. Prefer a stored Supabase copy when this or `photo.url` has one. */
  photoUrl?: string | null;
  raceRecord: RaceRecord;
  featured: boolean;
  saves: number;
  saved: boolean;
  mine: boolean;
  status: "draft" | "published" | "hidden";
  cover: MediaRef | null;
  photoCount: number;
  videoCount: number;
  publishedAt: string | null;
  updatedAt: string;
  /** Offspring on public Stayblz racing pages. */
  runners?: number;
}

export interface ProgenyStats {
  runners: number;
  winners: number;
  stakesWinners: number;
  gradedWinners: number;
  starts: number;
  wins: number;
  places: number;
  shows: number;
  earnings: { currency: string; amount: number }[];
  surfaces: { surface: string; starts: number; wins: number }[];
  winDistance: { average: number; shortest: number; longest: number } | null;
  from: string | null;
  to: string | null;
}
export interface TopHorse {
  id: string;
  name: string;
  foaled: number | null;
  sex: string;
  sire: string;
  dam: string;
  damSire: string;
  starts: number;
  wins: number;
  places: number;
  shows: number;
  stakesWins: number;
  lastRun: string | null;
  catalog?: boolean;
}
export interface Offspring extends Partial<ProgenyStats> {
  named: number;
  top?: TopHorse[];
  crosses?: { damSire: string; runners: number; winners: number; starts: number; wins: number }[];
}
export interface Cross extends Partial<ProgenyStats> {
  named: number;
  top?: TopHorse[];
}

export interface StallionProfile extends StallionCard {
  registry: string;
  registration: string;
  feeNote: string;
  bookingFee: number | null;
  shippingNote: string;
  programs: string;
  pedigree: Pedigree;
  highlights: string[];
  genetics: Genetics;
  fertilityRate: number | null;
  fertilityNote: string;
  description: string;
  geneticsNote?: string;
  speedFigure?: string;
  raceRecordSourceUrl?: string;
  pedigreeSourceUrl?: string;
  recordAsOf?: string | null;
  progenyStakesWinners?: number | null;
  progenyGradedWinners?: number | null;
  progenyG1Winners?: number | null;
  /** Cents. */
  progenyEarnings?: number | null;
  progenyNote?: string;
  videoUrls?: string[];
  brochureUrl?: string;
  inquiriesOpen: boolean;
  racingHorseId: string | null;
  racing: (ProgenyStats & { id: string; name: string; foaled: number | null }) | null;
  hiddenReason: string;
  featuredUntil?: string | null;
  media: { id: string; kind: "photo" | "video"; width: number | null; height: number | null; duration: number | null; poster: boolean }[];
  documents: { id: string; name: string; size: number }[];
  offspring: Offspring | null;
  owner: { views30: number; requests: number; newRequests: number } | null;
  /** Present on the stallion page. Missing `unclaimed` on the card is treated as false. */
  claim?: { pending: boolean; mine: MyClaimRef | null };
}

export interface MyStallion extends StallionCard {
  hiddenReason: string;
  featuredUntil: string | null;
  inquiriesOpen: boolean;
  views30: number;
  daily: number[];
  requests: number;
  newRequests: number;
}

export interface SharedAncestor {
  name: string;
  sire: number[];
  dam: number[];
  notation: string;
  bothSides: boolean;
  through: boolean;
}
export interface GeneticCheck {
  key: string;
  label: string;
  name: string;
  inheritance: "recessive" | "dominant";
  stallion: 0 | 1 | 2 | null;
  mare: 0 | 1 | 2 | null;
  level: "danger" | "warn" | "test" | "clear";
  chance: number | null;
  message: string;
}
export interface MatingReport {
  stallion: { id: string; name: string; breed: string };
  mare: { name: string; breed: string; pedigree: Pedigree };
  foal: Pedigree;
  shared: SharedAncestor[];
  inbreeding: { percent: number; named: number; possible: number };
  genetics: GeneticCheck[];
  crosses: { exact: Cross | null; sireLine: Cross | null; sireLineName: string; asDamSire: Cross | null; mareSire: string };
  notes: string[];
}
export interface Match {
  stallion: StallionCard;
  inbreeding: number;
  shared: { name: string; notation: string }[];
  sharedCount: number;
  genetics: { level: GeneticCheck["level"]; tests: string[] } | null;
  cross: { runners: number; winners: number; wins: number } | null;
}

/** A mare as typed in a form (sent to the API). */
export interface MareDraft {
  name: string;
  breed: string;
  foaled: number | null;
  registration: string;
  pedigree: Pedigree;
  genetics: Genetics;
  racingHorseId?: string | null;
  catalog?: boolean;
}
export interface SavedMare extends MareDraft {
  id: string;
  color: string;
  notes: string;
  updatedAt: string;
}

export interface BreedingRequest {
  id: string;
  stallionId: string | null;
  stallionName: string;
  senderName: string;
  ownerName: string | null;
  conversationId: string | null;
  mare: { name?: string; breed?: string; foaled?: number | null; sire?: string; dam?: string; damSire?: string; registration?: string; status?: string };
  seasonYear: number | null;
  method: string;
  message: string;
  status: "new" | "talking" | "booked" | "declined" | "closed" | "held";
  /** Saved, not sent as a chat, because the farm is not on Stayblz yet. */
  held?: boolean;
  farmContact?: FarmContact | null;
  ownerNote?: string;
  cover: MediaRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface RacingHorse {
  id: string;
  name: string;
  country: string;
  foaled: number | null;
  sex: string;
  color: string;
  breed: string;
  sire: string;
  dam: string;
  damSire: string;
}

export interface SearchResult {
  stallions: StallionCard[];
  total: number;
  page: number;
  more: boolean;
  facets?: { total: number; breeds: { value: string; count: number }[]; regions: { value: string; count: number }[] };
}

/** A farm page: contact, claim state, and one page of published stallions (60). */
export interface FarmPage {
  id: string;
  name: string;
  phone: string;
  email: string;
  website: string;
  location: string;
  region: string;
  claimed: boolean;
  listedBy?: "stayblz" | "owner";
  canEdit?: boolean;
  claimPending?: boolean;
  unclaimedStallions?: number;
  mine?: MyClaimRef | null;
  stallions: StallionCard[];
  total: number;
  page: number;
  more: boolean;
}

/** A claim as the claims lists return it. */
export interface StallionClaim {
  id: string;
  scope: "farm" | "stallion";
  status: MyClaimRef["status"];
  farmId: string | null;
  farmName: string | null;
  stallionId: string | null;
  stallionName: string | null;
  claimantId?: string;
  claimantName?: string;
  contactName: string;
  roleAtFarm: string;
  phone: string;
  email: string;
  website: string;
  note: string;
  evidence: string;
  createdAt: string;
  updatedAt: string;
  decidedAt?: string | null;
  decisionNote?: string;
}

export interface ClaimInput {
  confirm: true;
  contactName: string;
  roleAtFarm: string;
  phone: string;
  email: string;
  website: string;
  evidence: string;
  note: string;
  scope?: "stallion";
}

export interface ImportSummary {
  format?: string;
  batches?: number;
  rows: number;
  created: number;
  createdAssigned: number;
  updated: number;
  updatedAssigned: number;
  assigned?: number;
  skippedClaimed: number;
  duplicates: number;
  errors: number;
  rehosted?: number;
  failed?: number;
  skipped_owner_photo?: number;
  kept?: number;
  results: { row: number; status: string; message?: string; stallionId?: string; photo?: string; photoReason?: string }[];
}
