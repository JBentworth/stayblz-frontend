/**
 * Feature switches from GET /api/features. A missing key stays off.
 * A key is on only when the payload says true or "on".
 */
import { useEffect, useState } from "react";
import { api } from "../api";
import { whenRouteReadyPromise } from "../routeReady";

export type FeatureFlags = {
  ownershipStates: boolean;
  transfers: boolean;
  breedConfirmation: boolean;
  registryMemberships: boolean;
  registryFilings: boolean;
  matingMareInventory: boolean;
  registryDocumentCenter: boolean;
  stallionBreedingReport: boolean;
  workoutVideos: boolean;
  /** Upcoming GET/POST/DELETE /api/tv/alerts. A missing key stays off. */
  tvAlerts: boolean;
  /** GET /api/workout-horses. Off means the page is not found. A missing key stays off. */
  workoutHorseIndex: boolean;
  /** On-demand sale catalog lookup. A missing key stays off until the backend sends true. */
  catalogLookup: boolean;
  /** Pay-per-page unlock for a catalog hip. A missing key stays off. */
  catalogPaywall: boolean;
  /** Stayblz-built catalog page. A missing key stays off. */
  catalogAnyHorse: boolean;
  /** Quarter Horse sale catalogs. A missing key stays off. */
  qhCatalogs: boolean;
  aiMarkings: boolean;
  filingWizard: boolean;
  /** Nominations calendar. On only when /api/features says true or "on". A missing key stays off. */
  nominationsCalendar: boolean;
  /** Check kit: filled form, signature, and mailing cover. On only when true or "on". */
  nominationPay: boolean;
  /** Shows "Pay digitally — coming soon". A missing key stays off. */
  nominationChecks: boolean;
  /** Stable inventory uses the My horses cards. A missing key stays off. */
  stableInventoryCards: boolean;
  /** Bulk verify of nomination drafts. On only when /api/features says true or "on". A missing key stays off. */
  nominationsBulkVerify: boolean;
  /** Track directory. On when /api/features sends nominationsHub true (the API sets that only if FEATURE_NOMINATIONS_HUB is exactly "on"). */
  nominationsHub: boolean;
  /** Mail a nomination. On only when /api/features sends nominationMail true. */
  nominationMail: boolean;
  /** Admin track photo upload. On only when /api/features sends trackPhotoUpload true. */
  trackPhotoUpload: boolean;
  /** Bank linking. On only when /api/features sends bankLink true. */
  bankLink: boolean;
  /** Collections assistant. On only when /api/features sends aiCollections true. */
  aiCollections: boolean;
  /** Texting. On only when /api/features sends sms true or "on". A missing key stays off. */
  sms: boolean;
  /** Google sign-in. On only when /api/features sends googleSignIn true. A missing key stays off. */
  googleSignIn: boolean;
  /** Device passkeys. On only when /api/features sends passkeys true. A missing key stays off. */
  passkeys: boolean;
  /** Claim Game track trainers. On only when /api/features sends claimGameTrackTrainers true. A missing key stays off. */
  claimGameTrackTrainers: boolean;
  /** Entries as far as 28 days ahead. On only when /api/features sends entriesAhead true. A missing key stays off. */
  entriesAhead: boolean;
  /** Stored Stayblz Data Results archive. On only when /api/features sends resultsArchive true. A missing key stays off. */
  resultsArchive: boolean;
  /** Alert settings, deep-link prompts, and open tracking. On when /api/features says alertSettings, or VITE_FLAG_ALERT_SETTINGS is on. */
  alertSettings: boolean;
  /** Readable auction hip detail. On when /api/features says auctionCatalogReadable, or VITE_FLAG_AUCTION_CATALOG_READABLE is on. */
  auctionCatalogReadable: boolean;
  /** Readable auction hip list. Off unless /api/features says auctionListReadable, or VITE_FLAG_AUCTION_LIST_READABLE is on. */
  auctionListReadable: boolean;
  /** Gemini hip analysis extras. On when /api/features says hipAnalysisGemini, or VITE_FLAG_HIP_ANALYSIS_GEMINI is on. */
  hipAnalysisGemini: boolean;
  /** December 2026 phone usability fixes. Off unless /api/features says uxPolish1222, or VITE_FLAG_UX_POLISH_1222 is on. */
  uxPolish1222: boolean;
  /** Analyze Hip paywall and price test. Off unless /api/features says hipAiPaywall, or VITE_FLAG_HIP_AI_PAYWALL is on. */
  hipAiPaywall: boolean;
  /** Paid Gemini AI Fill on the horse editor. A missing key stays off. */
  horseAiFill: boolean;
  /** Horse-page sex, full career history, spoken finishes, and in-app charts. Off unless /api/features says horsePageHistory1223, or VITE_FLAG_HORSE_PAGE_HISTORY_1223 is on. */
  horsePageHistory1223: boolean;
  /** Alert sheet keeps push as the primary action and email as a smaller second choice. Off unless /api/features says alertPromptPushFirst1223, or VITE_FLAG_ALERT_PROMPT_PUSH_FIRST_1223 is on. */
  alertPromptPushFirst1223: boolean;
  /** Search past and upcoming race entries beyond the short race-data window. Off unless /api/features says searchUpcomingEntries1223, or VITE_FLAG_SEARCH_UPCOMING_ENTRIES_1223 is on. */
  searchUpcomingEntries1223: boolean;
  /** Signed-in community-style horse profiles on /h/… and /racing/horses/:id. On only when /api/features or VITE_FLAG_COMMUNITY_HORSE_PROFILE_1223 is the exact string "on". */
  communityHorseProfile1223: boolean;
  /** Anna, the Barn Office assistant. On when /api/features sends barnAssistant or FEATURE_BARN_ASSISTANT true or "on". */
  barnAssistant: boolean;
  /** Anna pricing and the barn approval screen. On only when /api/features sends annaPricing true. A missing key stays off. */
  annaPricing: boolean;
  /** Claim handoff, purse ledger, and later racing books. On only when /api/features sends barnRacingBooks true. */
  barnRacingBooks: boolean;
  /** QuickBooks import. On when /api/features sends quickbooksImport or FEATURE_QUICKBOOKS_IMPORT true or "on". */
  quickbooksImport: boolean;
  /** Reproduction and foaling. On when /api/features sends reproduction true or "on". A missing key stays off. */
  reproduction: boolean;
  /** Upcoming vs Past stakes lists. Off unless /api/features or /api/feature-flags says stakesUpcomingPast, or VITE_FLAG_STAKES_UPCOMING_PAST is on. */
  stakesUpcomingPast: boolean;
  /** Signed-in account deletion. On only when /api/features sends accountDeletion true. A missing key stays off. */
  accountDeletion: boolean;
  /** Content reports. On only when /api/features sends reports true. A missing key stays off. */
  reports: boolean;
  /** Sign in with Apple. On only when /api/features sends appleSignIn true. A missing key stays off. */
  appleSignIn: boolean;
  /** Apple in-app purchases. On only when /api/features sends appleIap true. A missing key stays off. */
  appleIap: boolean;
  /** Horse-page career summary, honest stats, and whole-page public fill. On unless VITE_FLAG_HORSE_CAREER_SUMMARY is exactly "off", or /api/features says off. */
  horseCareerSummary: boolean;
  /** Barns turn on texting from the Stayblz number pool. On only when /api/features sends smsSelfServeNumbers true. */
  smsSelfServeNumbers: boolean;
  /** Ready generated sale-book catalog pages. A missing key stays off. */
  generatedCatalogPages: boolean;
  /** Owner share sheet v2. On only when /api/features sends ownerSharesV2 as the exact string "on". */
  ownerSharesV2: boolean;
  /** Catalog breeding facts and Add to foaling list. A missing key stays off. */
  catalogBreedingStatus: boolean;
  /** Owner horse page Papers card for upload-and-store. Off unless /api/features or VITE_FLAG_HORSE_PAPERS_CARD_1230 is on. */
  horsePapersCard1230: boolean;
  /** Checked-open closes a pregnancy and lists open mares. A missing key stays off. */
  pregnancyCheckedOpen: boolean;
  /** Private shared horse watch groups. On when /api/features sends horseWatchGroups true. A missing key stays off. */
  horseWatchGroups: boolean;
  /** Barn Watch live cameras. On only when /api/features sends barnWatch true. A missing key stays off. */
  barnWatch: boolean;
  /** Barn Watch foaling voice calls. On only when /api/features sends barnWatchCalls true. A missing key stays off. */
  barnWatchCalls: boolean;
  /** Barn Watch TV pairing. On only when /api/features sends barnWatchTv true. A missing key stays off. */
  barnWatchTv: boolean;
};

const OFF: FeatureFlags = {
  ownershipStates: false,
  transfers: false,
  breedConfirmation: false,
  registryMemberships: false,
  registryFilings: false,
  matingMareInventory: false,
  registryDocumentCenter: false,
  stallionBreedingReport: false,
  workoutVideos: false,
  tvAlerts: false,
  workoutHorseIndex: false,
  catalogLookup: false,
  catalogPaywall: false,
  catalogAnyHorse: false,
  qhCatalogs: false,
  aiMarkings: false,
  filingWizard: false,
  nominationsCalendar: false,
  nominationPay: false,
  nominationChecks: false,
  stableInventoryCards: false,
  nominationsBulkVerify: false,
  nominationsHub: false,
  nominationMail: false,
  trackPhotoUpload: false,
  bankLink: false,
  aiCollections: false,
  sms: false,
  googleSignIn: false,
  passkeys: false,
  claimGameTrackTrainers: false,
  entriesAhead: false,
  resultsArchive: false,
  alertSettings: false,
  auctionCatalogReadable: false,
  auctionListReadable: false,
  hipAnalysisGemini: false,
  uxPolish1222: false,
  hipAiPaywall: false,
  horseAiFill: false,
  horsePageHistory1223: false,
  alertPromptPushFirst1223: false,
  searchUpcomingEntries1223: false,
  communityHorseProfile1223: false,
  barnAssistant: false,
  annaPricing: false,
  barnRacingBooks: false,
  quickbooksImport: false,
  reproduction: false,
  stakesUpcomingPast: false,
  accountDeletion: false,
  reports: false,
  appleSignIn: false,
  appleIap: false,
  horseCareerSummary: true,
  smsSelfServeNumbers: false,
  generatedCatalogPages: false,
  ownerSharesV2: false,
  catalogBreedingStatus: false,
  horsePapersCard1230: false,
  pregnancyCheckedOpen: false,
  horseWatchGroups: false,
  barnWatch: false,
  barnWatchCalls: false,
  barnWatchTv: false,
};

function flagOn(value: unknown) {
  return value === true || value === "on";
}

const KEYS = Object.keys(OFF) as (keyof FeatureFlags)[];

/** True only when /api/features says tvAlerts is on. A missing key must not call the alerts API. */
let alertsOnServer = false;

export function tvAlertsOnServer() {
  return alertsOnServer;
}

let cache: FeatureFlags | null = null;
let pending: Promise<FeatureFlags> | null = null;
/** The last features request failed. A failure is not cached, so a retry can ask again. */
let failed = false;
const listeners = new Set<(flags: FeatureFlags) => void>();
const FEATURES_STORE = "stayblz.features.last";
const FEATURE_RETRY_MS = [400, 900];

function readStoredFeatureBody(): Record<string, unknown> | null {
  try {
    const raw = sessionStorage.getItem(FEATURES_STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeStoredFeatureBody(body: unknown) {
  try {
    sessionStorage.setItem(FEATURES_STORE, JSON.stringify(body ?? {}));
  } catch {
    /* Last known flags are optional across reloads. */
  }
}

/** Flags from the last successful `/api/features` answer in this tab. */
export function lastKnownFeatures(): FeatureFlags | null {
  const body = readStoredFeatureBody();
  return body ? readFlags(body) : null;
}

function startingFlags(): FeatureFlags {
  return cache ?? lastKnownFeatures() ?? OFF;
}

function pause(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function publish(flags: FeatureFlags) {
  cache = flags;
  failed = false;
  listeners.forEach((hear) => hear(flags));
}

function readFlags(body: unknown): FeatureFlags {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const source = raw.features && typeof raw.features === "object" ? (raw.features as Record<string, unknown>) : raw;
  const next = { ...OFF };
  for (const key of KEYS) {
    if (flagOn(source[key])) next[key] = true;
  }
  alertsOnServer = next.tvAlerts;
  if (flagOn(source.FEATURE_CATALOG_LOOKUP)) next.catalogLookup = true;
  if (flagOn(source.FEATURE_CATALOG_PAYWALL)) next.catalogPaywall = true;
  if (flagOn(source.FEATURE_CATALOG_ANY_HORSE)) next.catalogAnyHorse = true;
  next.qhCatalogs =
    flagOn(source.qhCatalogs) ||
    flagOn(source.FEATURE_QH_CATALOGS);
  next.nominationsCalendar =
    source.nominationsCalendar === true ||
    source.nominationsCalendar === "on" ||
    source.FEATURE_NOMINATIONS_CALENDAR === true ||
    source.FEATURE_NOMINATIONS_CALENDAR === "on";
  next.nominationPay =
    source.nominationPay === true ||
    source.nominationPay === "on" ||
    source.FEATURE_NOMINATION_PAY === true ||
    source.FEATURE_NOMINATION_PAY === "on";
  next.nominationChecks =
    source.nominationChecks === true ||
    source.nominationChecks === "on" ||
    source.NOMINATION_CHECKS === true ||
    source.NOMINATION_CHECKS === "on";
  next.stableInventoryCards =
    source.stableInventoryCards === true ||
    source.stableInventoryCards === "on" ||
    source.FEATURE_STABLE_INVENTORY_CARDS === true ||
    source.FEATURE_STABLE_INVENTORY_CARDS === "on";
  next.nominationsBulkVerify =
    source.nominationsBulkVerify === true ||
    source.nominationsBulkVerify === "on" ||
    source.NOMINATIONS_BULK_VERIFY === true ||
    source.NOMINATIONS_BULK_VERIFY === "on";
  next.nominationsHub = source.nominationsHub === true || source.FEATURE_NOMINATIONS_HUB === "on";
  next.nominationMail = source.nominationMail === true;
  next.alertSettings = flagOn(source.alertSettings) || viteAlertSettingsOn();
  next.auctionCatalogReadable = flagOn(source.auctionCatalogReadable) || viteAuctionCatalogReadableOn();
  next.auctionListReadable = flagOn(source.auctionListReadable) || viteAuctionListReadableOn();
  next.hipAnalysisGemini = flagOn(source.hipAnalysisGemini) || viteHipAnalysisGeminiOn();
  next.uxPolish1222 = flagOn(source.uxPolish1222) || viteUxPolish1222On();
  next.hipAiPaywall = flagOn(source.hipAiPaywall) || viteHipAiPaywallOn();
  next.horsePageHistory1223 = flagOn(source.horsePageHistory1223) || viteHorsePageHistory1223On();
  next.alertPromptPushFirst1223 = flagOn(source.alertPromptPushFirst1223) || viteAlertPromptPushFirst1223On();
  next.searchUpcomingEntries1223 = flagOn(source.searchUpcomingEntries1223) || viteSearchUpcomingEntries1223On();
  next.communityHorseProfile1223 = source.communityHorseProfile1223 === "on" || viteCommunityHorseProfile1223On();
  next.barnAssistant = flagOn(source.barnAssistant) || flagOn(source.FEATURE_BARN_ASSISTANT);
  next.annaPricing = flagOn(source.annaPricing);
  next.barnRacingBooks = source.barnRacingBooks === true;
  next.quickbooksImport = flagOn(source.quickbooksImport) || flagOn(source.FEATURE_QUICKBOOKS_IMPORT);
  next.reproduction = flagOn(source.reproduction) || flagOn(source.FEATURE_REPRODUCTION);
  next.stakesUpcomingPast =
    flagOn(source.stakesUpcomingPast) ||
    flagOn(source.FEATURE_STAKES_UPCOMING_PAST) ||
    viteStakesUpcomingPastOn();
  next.horseCareerSummary = horseCareerSummaryFrom(source);
  next.smsSelfServeNumbers = source.smsSelfServeNumbers === true;
  next.ownerSharesV2 = source.ownerSharesV2 === "on" || source.FEATURE_OWNER_SHARES_V2 === "on";
  next.horsePapersCard1230 = flagOn(source.horsePapersCard1230) || viteHorsePapersCard1230On();
  next.pregnancyCheckedOpen = flagOn(source.pregnancyCheckedOpen);
  next.horseWatchGroups = flagOn(source.horseWatchGroups);
  next.barnWatch = flagOn(source.barnWatch);
  next.barnWatchCalls = flagOn(source.barnWatchCalls);
  next.barnWatchTv = flagOn(source.barnWatchTv);
  return next;
}

/** Preview switch for the owner Papers card. A missing value stays off. */
function viteHorsePapersCard1230On() {
  const raw = String(import.meta.env.VITE_FLAG_HORSE_PAPERS_CARD_1230 ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Career summary stays on unless the Vite flag or /api/features is exactly off. */
export function horseCareerSummaryFrom(source?: Record<string, unknown> | null): boolean {
  if (viteHorseCareerSummaryOff()) return false;
  if (!source) return true;
  const value = source.horseCareerSummary ?? source.FEATURE_HORSE_CAREER_SUMMARY;
  if (value === false || value === "off") return false;
  return true;
}

export function horseCareerSummaryOn(flags?: Pick<FeatureFlags, "horseCareerSummary"> | null): boolean {
  if (viteHorseCareerSummaryOff()) return false;
  if (flags && flags.horseCareerSummary === false) return false;
  return true;
}

function viteHorseCareerSummaryOff() {
  return String(import.meta.env.VITE_FLAG_HORSE_CAREER_SUMMARY ?? "").trim().toLowerCase() === "off";
}

/** Local or preview switch. A missing value stays off, same as the other flags. */
function viteAlertSettingsOn() {
  const raw = String(import.meta.env.VITE_FLAG_ALERT_SETTINGS ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Local or preview switch for the readable auction catalog. A missing value stays off. */
function viteAuctionCatalogReadableOn() {
  const raw = String(import.meta.env.VITE_FLAG_AUCTION_CATALOG_READABLE ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Local or preview switch for the readable auction hip list. A missing value stays off. */
function viteAuctionListReadableOn() {
  const raw = String(import.meta.env.VITE_FLAG_AUCTION_LIST_READABLE ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Local or preview switch for Gemini hip analysis. A missing value stays off. */
function viteHipAnalysisGeminiOn() {
  const raw = String(import.meta.env.VITE_FLAG_HIP_ANALYSIS_GEMINI ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for the December 2026 phone usability fixes. A missing value stays off. */
function viteUxPolish1222On() {
  const raw = String(import.meta.env.VITE_FLAG_UX_POLISH_1222 ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for the Analyze Hip paywall. A missing value stays off. */
function viteHipAiPaywallOn() {
  const raw = String(import.meta.env.VITE_FLAG_HIP_AI_PAYWALL ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for horse-page sex, career history, spoken finishes, and in-app charts. A missing value stays off. */
function viteHorsePageHistory1223On() {
  const raw = String(import.meta.env.VITE_FLAG_HORSE_PAGE_HISTORY_1223 ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for the push-first alert sheet. A missing value stays off. */
function viteAlertPromptPushFirst1223On() {
  const raw = String(import.meta.env.VITE_FLAG_ALERT_PROMPT_PUSH_FIRST_1223 ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for search across past and upcoming race entries. A missing value stays off. */
function viteSearchUpcomingEntries1223On() {
  const raw = String(import.meta.env.VITE_FLAG_SEARCH_UPCOMING_ENTRIES_1223 ?? "").trim().toLowerCase();
  return raw === "on" || raw === "true" || raw === "1";
}

/** Preview switch for the signed-in community horse profile. Only the exact string "on" turns it on. */
function viteCommunityHorseProfile1223On() {
  return String(import.meta.env.VITE_FLAG_COMMUNITY_HORSE_PROFILE_1223 ?? "").trim() === "on";
}

/** Preview switch for Upcoming vs Past stakes. On only when the value is exactly `on`. */
function viteStakesUpcomingPastOn() {
  return String(import.meta.env.VITE_FLAG_STAKES_UPCOMING_PAST ?? "").trim() === "on";
}

async function fetchFeatures(attempt = 0): Promise<FeatureFlags> {
  try {
    const body = await api.get<Record<string, unknown>>("/api/features", { background: true, cache: "reload" });
    let flags = readFlags(body);
    /* /api/features already carries stakesUpcomingPast. /api/feature-flags is not on the live API. */
    writeStoredFeatureBody({ ...(body && typeof body === "object" ? body : {}), stakesUpcomingPast: flags.stakesUpcomingPast });
    publish(flags);
    return cache as FeatureFlags;
  } catch (reason) {
    if (attempt < FEATURE_RETRY_MS.length) {
      await pause(FEATURE_RETRY_MS[attempt]);
      return fetchFeatures(attempt + 1);
    }
    throw reason;
  }
}

function fallbackFlags(): FeatureFlags {
  return lastKnownFeatures() ?? {
    ...OFF,
    alertSettings: viteAlertSettingsOn(),
    auctionCatalogReadable: viteAuctionCatalogReadableOn(),
    auctionListReadable: viteAuctionListReadableOn(),
    hipAnalysisGemini: viteHipAnalysisGeminiOn(),
    uxPolish1222: viteUxPolish1222On(),
    hipAiPaywall: viteHipAiPaywallOn(),
    horsePageHistory1223: viteHorsePageHistory1223On(),
    alertPromptPushFirst1223: viteAlertPromptPushFirst1223On(),
    searchUpcomingEntries1223: viteSearchUpcomingEntries1223On(),
    communityHorseProfile1223: viteCommunityHorseProfile1223On(),
    stakesUpcomingPast: viteStakesUpcomingPastOn(),
    horseCareerSummary: horseCareerSummaryFrom(null),
  };
}

/** One request for the whole app. Later callers share the same result. A failed request is not stored. */
export function loadFeatures(): Promise<FeatureFlags> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    const known = lastKnownFeatures();
    if (known) {
      publish(known);
      pending = Promise.resolve(known);
      // Catalog and other gates paint from last-known flags, then need the fresh answer.
      void whenRouteReadyPromise().then(() => {
        void fetchFeatures().catch(() => undefined);
      });
      return pending;
    }
    pending = whenRouteReadyPromise()
      .then(() => fetchFeatures())
      .catch(() => {
        alertsOnServer = lastKnownFeatures()?.tvAlerts ?? false;
        failed = true;
        pending = null;
        return fallbackFlags();
      });
  }
  return pending;
}

/** True when the last features request failed and no successful answer is stored. */
export function featuresRequestFailed() {
  return failed && cache === null;
}

/** Forget a failed features request and ask again. */
export function reloadFeatures(): Promise<FeatureFlags> {
  cache = null;
  pending = null;
  failed = false;
  pending = fetchFeatures().catch(() => {
    alertsOnServer = lastKnownFeatures()?.tvAlerts ?? false;
    failed = true;
    pending = null;
    return fallbackFlags();
  });
  return pending;
}

export function useFeatures(): FeatureFlags {
  const [flags, setFlags] = useState<FeatureFlags>(startingFlags);
  useEffect(() => {
    let live = true;
    let tries = 0;
    let timer = 0;
    const hear = (next: FeatureFlags) => {
      if (live) setFlags(next);
    };
    const apply = (next: FeatureFlags) => {
      if (!live) return;
      if (!featuresRequestFailed()) {
        setFlags(next);
        return;
      }
      setFlags(lastKnownFeatures() ?? next);
      if (tries >= 3) return;
      tries += 1;
      timer = window.setTimeout(() => {
        if (!live) return;
        void reloadFeatures().then(apply);
      }, 1200);
    };
    listeners.add(hear);
    void loadFeatures().then(apply);
    return () => {
      live = false;
      window.clearTimeout(timer);
      listeners.delete(hear);
    };
  }, []);
  return flags;
}

/** Catalog buttons, tabs, and menu items stay hidden unless both switches are on. */
export function catalogScreensOn(flags: Pick<FeatureFlags, "catalogLookup" | "catalogAnyHorse">): boolean {
  return flags.catalogLookup && flags.catalogAnyHorse;
}

/** Flags, whether the request finished, and whether it failed. Catalog stays off until it answers. */
export function useFeatureGate(): { flags: FeatureFlags; ready: boolean; settled: boolean; failed: boolean; retry: () => void } {
  const [flags, setFlags] = useState<FeatureFlags>(startingFlags);
  const [ready, setReady] = useState(cache !== null || lastKnownFeatures() !== null);
  const [settled, setSettled] = useState(cache !== null);
  const [failedNow, setFailedNow] = useState(false);
  const [gen, setGen] = useState(0);
  useEffect(() => {
    let live = true;
    const hear = (next: FeatureFlags) => {
      if (!live) return;
      setFlags(next);
      setReady(true);
      setSettled(true);
      setFailedNow(false);
    };
    listeners.add(hear);
    loadFeatures().then((next) => {
      if (!live) return;
      const bad = featuresRequestFailed();
      const fallback = lastKnownFeatures();
      setFailedNow(bad && !fallback);
      if (!bad) setFlags(next);
      else if (fallback) setFlags(fallback);
      setReady(true);
      setSettled(true);
    });
    return () => {
      live = false;
      listeners.delete(hear);
    };
  }, [gen]);
  return {
    flags,
    ready,
    settled,
    failed: failedNow,
    retry: () => {
      setReady(false);
      setSettled(false);
      setFailedNow(false);
      reloadFeatures();
      setGen((n) => n + 1);
    },
  };
}

/** True when Anna pricing is on hold. Hide the price screen, Approve Anna, and the consent dialog. */
export function annaPricingHeld(annaPricing: boolean, offer?: { pricingHeld?: boolean } | null) {
  return annaPricing !== true || offer?.pricingHeld === true;
}
