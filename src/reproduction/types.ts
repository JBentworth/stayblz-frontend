export type ServiceMode = "in_house" | "outsourced";
export type MareRole = "broodmare" | "donor" | "recip" | "both";
export type ReproStatus =
  | "open"
  | "in_heat"
  | "bred"
  | "flushed"
  | "transferred"
  | "in_foal"
  | "foal_watch"
  | "foaled"
  | "resting"
  | "archived";
export type RecipStatus = "available" | "synced" | "assigned" | "pregnant" | "foaled";
export type BreedingMethod = "live_cover" | "cooled_ai" | "frozen_ai" | "embryo_transfer";
export type InductionAgent = "none" | "deslorelin" | "hcg" | "natural";
export type CycleStatus = "active" | "bred" | "flushed" | "pregnant" | "open" | "reabsorbed" | "foaled" | "cancelled";
export type CheckType =
  | "palpation"
  | "ultrasound"
  | "pregnancy_check"
  | "pre_breeding"
  | "post_ovulation"
  | "flush_check"
  | "foal_check";
export type PregnancyStatus = "unknown" | "open" | "pregnant" | "twin" | "reabsorbed";
export type ReminderType =
  | "mare_check"
  | "deslorelin_window"
  | "breed_window"
  | "ovulation_check"
  | "flush_day"
  | "preg_check_14"
  | "preg_check_25"
  | "preg_check_45"
  | "foal_watch"
  | "custom";
export type ReminderStatus = "pending" | "sent" | "completed" | "dismissed";
export type EtOutcome = "pending" | "transferred" | "pregnant" | "failed" | "open";
export type TransferType = "fresh" | "cooled_shipped" | "frozen";
export type PregnancyState = "in_foal" | "foal_watch" | "foaled" | "lost" | "open";
export type AlertLevel = "normal" | "watching" | "imminent";
export type ShareType = "update" | "pregnancy_report" | "foaling_report" | "mare_check";
export type InductionPref = "deslorelin" | "natural" | "hcg";

export type ServiceFields = {
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
};

export type Mare = {
  id: string;
  memberHorseId: string;
  horseName: string;
  sire?: string;
  dam?: string;
  damSire?: string;
  ownership: "stable" | "client";
  clientName: string;
  billingClientId?: string | null;
  ownerHorseId: string | null;
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
  role: MareRole;
  reproductiveStatus: ReproStatus;
  recipStatus: RecipStatus | null;
  recipSyncDate: string | null;
  recipNotes: string;
  notes: string;
  pregnancyId?: string | null;
  inFoalTo?: string | null;
  stallionId?: string | null;
  breedDates?: string[];
  conceptionDate?: string | null;
  expectedFoalingDate?: string | null;
  foalWatchStartDate?: string | null;
  foaledAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Cycle = {
  id: string;
  memberHorseId: string;
  seasonYear: number;
  cycleNumber: number;
  breedingMethod: BreedingMethod;
  stallionId: string | null;
  stallionName: string;
  stallionFarm: string;
  stallionContact: string;
  breedingDates: string[];
  inductionAgent: InductionAgent;
  inductionAt: string | null;
  ovulationAt: string | null;
  status: CycleStatus;
  notes: string;
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Check = {
  id: string;
  memberHorseId: string;
  cycleId: string | null;
  embryoTransferId: string | null;
  checkedAt: string;
  checkedBy: string | null;
  checkType: CheckType;
  leftFollicleMm: number | null;
  rightFollicleMm: number | null;
  uterineEdemaGrade: number | null;
  cervixTone: string;
  clPresent: boolean | null;
  ovulationDetected: boolean | null;
  pregnancyStatus: PregnancyStatus;
  gestationalDays: number | null;
  vesicleSizeMm: number | null;
  heartbeatDetected: boolean | null;
  treatmentGiven: string;
  notes: string;
  aiAnalysis: unknown;
  billingChargeId: string | null;
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EmbryoTransfer = {
  id: string;
  donorHorseId: string;
  cycleId: string | null;
  flushDate: string | null;
  embryoCount: number | null;
  embryoGrade: 1 | 2 | 3 | 4 | null;
  embryoStage: string;
  embryoSize: string;
  transferType: TransferType;
  transferDate: string | null;
  recipHorseId: string | null;
  outcome: EtOutcome;
  notes: string;
  billingChargeId: string | null;
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Reminder = {
  id: string;
  memberHorseId: string;
  cycleId: string | null;
  pregnancyId: string | null;
  reminderType: ReminderType;
  title: string;
  dueAt: string;
  status: ReminderStatus;
  notes: string;
  sentAt: string | null;
  createdAt: string;
};

export type Pregnancy = {
  id: string;
  carryingHorseId: string;
  donorHorseId: string | null;
  stallionId: string | null;
  stallionName: string;
  cycleId: string | null;
  embryoTransferId: string | null;
  conceptionDate: string;
  expectedFoalingDate: string;
  foalWatchStartDate: string;
  breedDates?: string[];
  foaledAt?: string | null;
  status: PregnancyState;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type PatchMarePayload = {
  role?: MareRole;
  reproductiveStatus?: ReproStatus;
  ownership?: Mare["ownership"];
  billingClientId?: string | null;
  clientName?: string;
  serviceMode?: ServiceMode | string | null;
  providerName?: string | null;
  locationName?: string | null;
  notes?: string;
  recipStatus?: RecipStatus | null;
  recipSyncDate?: string | null;
  recipNotes?: string;
  inFoalTo?: string | null;
  stallionName?: string | null;
  stallionId?: string | null;
  breedDates?: string[];
  conceptionDate?: string | null;
  expectedFoalingDate?: string | null;
  foaledAt?: string | null;
};

export type PatchPregnancyPayload = {
  conceptionDate?: string | null;
  stallionId?: string | null;
  stallionName?: string | null;
  breedDates?: string[];
  expectedFoalingDate?: string | null;
  foalWatchStartDate?: string | null;
  status?: PregnancyState;
  notes?: string;
};

export type RecordFoalingPayload = {
  foaledAt?: string | null;
  presentation?: string;
  assistanceNeeded?: boolean;
  foalSex?: string;
  foalColor?: string;
  foalMarkings?: string;
  birthWeightLbs?: number | null;
  placentaPassedAt?: string | null;
  placentaIntact?: boolean | null;
  stoodAt?: string | null;
  nursedAt?: string | null;
  iggLevel?: number | null;
  vetNotes?: string;
};

export type WatchLog = {
  id: string;
  pregnancyId: string;
  checkedAt: string;
  checkedBy: string | null;
  udderScore: number | null;
  waxing: boolean | null;
  milkCalciumPpm: number | null;
  milkPh: number | null;
  vulvaRelaxation: number | null;
  tailheadRelaxation: number | null;
  temperatureF: number | null;
  alertLevel: AlertLevel;
  notes: string;
  createdAt: string;
};

export type Foaling = {
  id: string;
  pregnancyId: string;
  foaledAt: string;
  presentation: string;
  assistanceNeeded: boolean;
  foalSex: string;
  foalColor: string;
  foalMarkings: string;
  birthWeightLbs: number | null;
  placentaPassedAt: string | null;
  placentaIntact: boolean | null;
  stoodAt: string | null;
  nursedAt: string | null;
  iggLevel: number | null;
  vetNotes: string;
  billingChargeId: string | null;
  createdMemberHorseId: string | null;
  createdOwnerHorseId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Media = {
  id: string;
  checkId: string;
  memberHorseId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
};

export type Share = {
  id: string;
  memberHorseId: string;
  billingClientId: string | null;
  reportType: ShareType;
  title: string;
  customNote: string;
  includedCheckIds: string[];
  includedMediaIds: string[];
  pregnancyId: string | null;
  foalingRecordId: string | null;
  recipientName: string;
  recipientEmail: string;
  recipientPhone: string;
  sentVia: "link" | "email" | "sms" | "both";
  sentAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  viewCount: number;
  active: boolean;
  sharePath: string;
  createdAt: string;
  recipients?: ShareRecipient[];
};

export type ShareRecipientSource = "owner" | "co_owner" | "billed_client" | "manual";

export type ShareRecipient = {
  id: string;
  name: string;
  email: string;
  phone: string;
  source?: ShareRecipientSource | string;
  ownershipPercent?: number | null;
  sendEmail?: boolean;
  sendSms?: boolean;
  deliveryStatus?: string;
  emailStatus?: string;
  smsStatus?: string;
  firstViewedAt?: string | null;
  lastViewedAt?: string | null;
  viewCount?: number;
  lastRemindedAt?: string | null;
  sentAt?: string | null;
};

export type ShareSectionId =
  | "foaling_countdown"
  | "mare_checks"
  | "ultrasounds"
  | "vet_visits"
  | "farrier_visits"
  | "care_log"
  | "photos"
  | "notes"
  | "race_results";

export type ShareSection = {
  id: ShareSectionId | string;
  label: string;
  available: boolean;
  selected?: boolean;
  items?: { id: string; label: string }[];
};

export type ShareCompose = {
  summary: string;
  autoUpdateOwners: boolean;
  example?: boolean;
  recipients: ShareRecipient[];
  sections: ShareSection[];
};

export type TimingRecommendation = {
  dominantFollicleMm: number | null;
  uterineEdemaGrade: number | null;
  breedingMethod: BreedingMethod;
  inductionPreference: InductionPref;
  deslorelin: { administerNow: boolean; reason: string; expectedOvulationHours: [number, number] | null };
  naturalWindow: { open: boolean; reason: string; coverEveryHours: number | null };
  breedingWindow: { summary: string; hoursAfterInduction: [number, number] | null; hoursAroundOvulation: [number, number] | null };
  nextCheckHours: number;
  nextCheckReason: string;
};

export type UltrasoundAnalysis = {
  summary: string;
  scan_type: "ovarian_follicle" | "uterine_edema" | "pregnancy" | "unknown";
  estimated_follicle_mm: number | null;
  estimated_edema_grade: number | null;
  pregnancy_detected: boolean | null;
  estimated_gestational_days: number | null;
  twin_risk: boolean;
  breeding_timing_recommendation: string;
  confidence: "low" | "medium" | "high";
  disclaimer: string;
};

export type WalkthroughFindings = {
  left_follicle_mm: number | null;
  right_follicle_mm: number | null;
  uterine_edema_grade: number | null;
  pregnancy_status: PregnancyStatus | null;
  gestational_days: number | null;
  vesicle_size_mm: number | null;
  ovulation_detected: boolean | null;
  recommended_action: string;
};

export type Overview = {
  activeMares: number;
  maresDueForCheckToday: number;
  openSyncedRecips: number;
  activeEmbryoTransfers: number;
  inFoalCount: number;
  foalWatchCount: number;
  frozenEmbryosInStorage?: number;
  upcomingReminders: Reminder[];
};

export type IcsiStatus =
  | "scheduled"
  | "aspirated"
  | "in_lab"
  | "embryos_frozen"
  | "transferred"
  | "failed"
  | "canceled";

export type IcsiSession = {
  id: string;
  donorHorseId: string | null;
  donorMareName: string;
  stallionId: string | null;
  stallionName: string;
  aspirationDate: string | null;
  clinicName: string;
  labName: string;
  serviceMode: ServiceMode;
  providerName: string | null;
  locationName: string | null;
  status: IcsiStatus;
  oocytesCollected: number | null;
  oocytesMatured: number | null;
  oocytesCleaved: number | null;
  embryosProduced: number | null;
  ownership: "stable" | "client";
  billingClientId: string | null;
  clientName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type FrozenOrigin = "icsi" | "flushed_frozen" | "purchased";
export type FrozenSex = "unknown" | "colt" | "filly";
export type FrozenStatus = "in_storage" | "shipped" | "thawed" | "transferred" | "sold" | "discarded";
export type FrozenGrade = "1" | "2" | "3" | "4" | null;

export type FrozenEmbryo = {
  id: string;
  stableId: string;
  ownership: "stable" | "client";
  billingClientId: string | null;
  clientName: string;
  donorHorseId: string | null;
  donorMareName: string;
  stallionId: string | null;
  stallionName: string;
  origin: FrozenOrigin;
  grade: FrozenGrade;
  stage: string;
  sex: FrozenSex;
  freezeDate: string | null;
  labName: string;
  storageFacility: string;
  tankName: string;
  canister: string;
  caneCode: string;
  strawId: string;
  status: FrozenStatus;
  embryoTransferId: string | null;
  acquisitionCostCents: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type BillingPreset = {
  id: string;
  label: string;
  category: "breeding";
  unitCents: number;
  description: string;
};

export type BillingCharge = {
  id: string;
  horseId: string;
  horseName: string;
  clientId: string | null;
  category: string;
  description: string;
  quantity: number;
  unitCents: number;
  amountCents: number;
  serviceOn: string;
  status: string;
};

export type PublicReport = {
  title: string;
  reportType: ShareType;
  customNote: string;
  stableName: string;
  mare: { name: string; breed: string; color: string };
  breeding: { stallionName: string; breedingMethod: string; breedingDates: string[]; ovulationAt: string | null } | null;
  checks: Array<
    Pick<
      Check,
      | "id"
      | "checkedAt"
      | "checkType"
      | "leftFollicleMm"
      | "rightFollicleMm"
      | "uterineEdemaGrade"
      | "ovulationDetected"
      | "pregnancyStatus"
      | "gestationalDays"
      | "vesicleSizeMm"
      | "heartbeatDetected"
      | "treatmentGiven"
    >
  >;
  pregnancy: {
    status: PregnancyState;
    stallionName: string;
    conceptionDate: string;
    expectedFoalingDate: string;
    foalWatchStartDate: string;
  } | null;
  foaling: {
    foaledAt: string;
    foalSex: string;
    foalColor: string;
    foalMarkings: string;
    birthWeightLbs: number | null;
    stoodAt: string | null;
    nursedAt: string | null;
  } | null;
  media: { id: string; checkId: string; contentType: string; createdAt: string; url: string }[];
  expiresAt: string | null;
};

export type MareDetail = {
  mare: Mare;
  cycles: Cycle[];
  checks: Check[];
  pregnancy: Pregnancy | null;
  pregnancyHistory?: Pregnancy[];
};

export type CheckDraft = {
  cycleId: string | null;
  embryoTransferId: string | null;
  checkedAt: string;
  checkType: CheckType;
  leftFollicleMm: number | null;
  rightFollicleMm: number | null;
  uterineEdemaGrade: number | null;
  cervixTone: string;
  clPresent: boolean | null;
  ovulationDetected: boolean | null;
  pregnancyStatus: PregnancyStatus;
  gestationalDays: number | null;
  vesicleSizeMm: number | null;
  heartbeatDetected: boolean | null;
  treatmentGiven: string;
  notes: string;
  serviceMode: ServiceMode;
  providerName: string;
  locationName: string;
};
