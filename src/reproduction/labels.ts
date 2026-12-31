import type {
  AlertLevel,
  BreedingMethod,
  CheckType,
  CycleStatus,
  EtOutcome,
  InductionAgent,
  MareRole,
  PregnancyState,
  PregnancyStatus,
  RecipStatus,
  ReminderStatus,
  ReminderType,
  ReproStatus,
  ShareType,
  TransferType,
} from "./types";

export const ROLE_LABEL: Record<MareRole, string> = {
  broodmare: "Broodmare",
  donor: "Donor",
  recip: "Recipient",
  both: "Donor and recip",
};

export const STATUS_LABEL: Record<ReproStatus, string> = {
  open: "Open",
  in_heat: "In heat",
  bred: "Bred",
  flushed: "Flushed",
  transferred: "Transferred",
  in_foal: "In foal",
  foal_watch: "Foal watch",
  foaled: "Foaled",
  resting: "Resting",
  archived: "Archived",
};

export const RECIP_LABEL: Record<RecipStatus, string> = {
  available: "Available",
  synced: "Synced",
  assigned: "Assigned",
  pregnant: "Pregnant",
  foaled: "Foaled",
};

export const METHOD_LABEL: Record<BreedingMethod, string> = {
  live_cover: "Direct / Live Cover",
  cooled_ai: "Cooled AI",
  frozen_ai: "Frozen AI",
  embryo_transfer: "Embryo transfer",
};

export const METHOD_ORDER: BreedingMethod[] = ["live_cover", "cooled_ai", "frozen_ai", "embryo_transfer"];

export const INDUCTION_LABEL: Record<InductionAgent, string> = {
  none: "None",
  deslorelin: "Deslorelin",
  hcg: "hCG",
  natural: "Natural",
};

export const CYCLE_LABEL: Record<CycleStatus, string> = {
  active: "Active",
  bred: "Bred",
  flushed: "Flushed",
  pregnant: "Pregnant",
  open: "Open",
  reabsorbed: "Reabsorbed",
  foaled: "Foaled",
  cancelled: "Cancelled",
};

export const CHECK_LABEL: Record<CheckType, string> = {
  palpation: "Palpation",
  ultrasound: "Ultrasound",
  pregnancy_check: "Pregnancy check",
  pre_breeding: "Pre-breeding",
  post_ovulation: "Post-ovulation",
  flush_check: "Flush check",
  foal_check: "Foal check",
};

export const PREG_LABEL: Record<PregnancyStatus, string> = {
  unknown: "Unknown",
  open: "Open",
  pregnant: "Pregnant",
  twin: "Twin",
  reabsorbed: "Reabsorbed",
};

export const REMINDER_LABEL: Record<ReminderType, string> = {
  mare_check: "Mare check",
  deslorelin_window: "Deslorelin window",
  breed_window: "Breeding window",
  ovulation_check: "Ovulation check",
  flush_day: "Flush day",
  preg_check_14: "14-day pregnancy check",
  preg_check_25: "25-day pregnancy check",
  preg_check_45: "45-day pregnancy check",
  foal_watch: "Foal watch",
  custom: "Custom",
};

export const REMINDER_STATUS_LABEL: Record<ReminderStatus, string> = {
  pending: "Pending",
  sent: "Sent",
  completed: "Completed",
  dismissed: "Dismissed",
};

export const ET_OUTCOME_LABEL: Record<EtOutcome, string> = {
  pending: "Pending",
  transferred: "Transferred",
  pregnant: "Pregnant",
  failed: "Failed",
  open: "Open",
};

export const TRANSFER_LABEL: Record<TransferType, string> = {
  fresh: "Fresh",
  cooled_shipped: "Cooled / shipped",
  frozen: "Frozen",
};

export const PREGNANCY_STATE_LABEL: Record<PregnancyState, string> = {
  in_foal: "In foal",
  foal_watch: "Foal watch",
  foaled: "Foaled",
  lost: "Lost",
  open: "Open",
};

export const ALERT_LABEL: Record<AlertLevel, string> = {
  normal: "Normal",
  watching: "Watching",
  imminent: "Imminent",
};

export const FROZEN_ORIGIN_LABEL: Record<"icsi" | "flushed_frozen" | "purchased", string> = {
  icsi: "ICSI",
  flushed_frozen: "Flushed & frozen",
  purchased: "Purchased",
};

export const FROZEN_STATUS_LABEL: Record<"in_storage" | "shipped" | "thawed" | "transferred" | "sold" | "discarded", string> = {
  in_storage: "In storage",
  shipped: "Shipped",
  thawed: "Thawed",
  transferred: "Transferred",
  sold: "Sold",
  discarded: "Discarded",
};

export const FROZEN_SEX_LABEL: Record<"unknown" | "colt" | "filly", string> = {
  unknown: "Sex unknown",
  colt: "Colt",
  filly: "Filly",
};

export const SERVICE_MODE_LABEL: Record<"in_house" | "outsourced", string> = {
  in_house: "In-house",
  outsourced: "Outsourced",
};

export const ICSI_STATUS_LABEL: Record<
  "scheduled" | "aspirated" | "in_lab" | "embryos_frozen" | "transferred" | "failed" | "canceled",
  string
> = {
  scheduled: "Scheduled",
  aspirated: "Aspirated",
  in_lab: "In lab",
  embryos_frozen: "Embryos frozen",
  transferred: "Transferred",
  failed: "Failed",
  canceled: "Canceled",
};

export const SHARE_LABEL: Record<ShareType, string> = {
  update: "Barn update",
  pregnancy_report: "Pregnancy report",
  foaling_report: "Foaling report",
  mare_check: "Mare check",
};

export function labelOf<T extends string>(map: Record<T, string>, value: string | null | undefined, fallback = "—") {
  if (!value) return fallback;
  return (map as Record<string, string>)[value] ?? value.replace(/_/g, " ");
}
