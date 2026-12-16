/**
 * Feature switches from GET /api/features. Each care-network feature can be
 * turned off without a deploy. A missing key, or a failed request, stays on.
 */
import { useEffect, useState } from "react";
import { api } from "../api";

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
  /** Upcoming GET/POST/DELETE /api/tv/alerts. A missing key stays on. */
  tvAlerts: boolean;
  /** GET /api/workout-horses. Off means the page is not found. A missing key stays on. */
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
  /**
   * Several horses on one nomination payment. A missing key stays on.
   * false or "off" restores the single-horse tap path.
   */
  nominationMultiHorse: boolean;
  /** Shows "Pay digitally — coming soon". A missing key stays off. */
  nominationChecks: boolean;
  /** Stable inventory uses the My horses cards. A missing key stays off. */
  stableInventoryCards: boolean;
};

const ON: FeatureFlags = {
  ownershipStates: true,
  transfers: true,
  breedConfirmation: true,
  registryMemberships: true,
  registryFilings: true,
  matingMareInventory: true,
  registryDocumentCenter: true,
  stallionBreedingReport: true,
  workoutVideos: true,
  tvAlerts: true,
  workoutHorseIndex: true,
  catalogLookup: false,
  catalogPaywall: false,
  catalogAnyHorse: false,
  qhCatalogs: false,
  aiMarkings: true,
  filingWizard: true,
  nominationsCalendar: false,
  nominationPay: false,
  nominationMultiHorse: true,
  nominationChecks: false,
  stableInventoryCards: false,
};

const KEYS = Object.keys(ON) as (keyof FeatureFlags)[];

/** True only when /api/features says tvAlerts is on. A missing key must not call the alerts API. */
let alertsOnServer = false;

export function tvAlertsOnServer() {
  return alertsOnServer;
}

let cache: FeatureFlags | null = null;
let pending: Promise<FeatureFlags> | null = null;

function readFlags(body: unknown): FeatureFlags {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const source = raw.features && typeof raw.features === "object" ? (raw.features as Record<string, unknown>) : raw;
  const next = { ...ON };
  for (const key of KEYS) {
    if (source[key] === false) next[key] = false;
  }
  alertsOnServer = source.tvAlerts === true;
  next.catalogLookup = source.catalogLookup === true || source.FEATURE_CATALOG_LOOKUP === true;
  next.catalogPaywall = source.catalogPaywall === true || source.FEATURE_CATALOG_PAYWALL === true;
  next.catalogAnyHorse = source.catalogAnyHorse === true || source.FEATURE_CATALOG_ANY_HORSE === true;
  next.qhCatalogs =
    source.qhCatalogs === true ||
    source.qhCatalogs === "on" ||
    source.FEATURE_QH_CATALOGS === true ||
    source.FEATURE_QH_CATALOGS === "on";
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
  if (
    source.nominationMultiHorse === false ||
    source.nominationMultiHorse === "off" ||
    source.FEATURE_NOMINATION_MULTI_HORSE === false ||
    source.FEATURE_NOMINATION_MULTI_HORSE === "off"
  ) {
    next.nominationMultiHorse = false;
  }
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
  return next;
}

/** One request for the whole app. Later callers share the same result. */
export function loadFeatures(): Promise<FeatureFlags> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = api
      .get<Record<string, unknown>>("/api/features")
      .then((body) => {
        cache = readFlags(body);
        return cache;
      })
      .catch(() => {
        alertsOnServer = false;
        cache = ON;
        return cache;
      });
  }
  return pending;
}

export function useFeatures(): FeatureFlags {
  const [flags, setFlags] = useState<FeatureFlags>(cache ?? ON);
  useEffect(() => {
    let live = true;
    loadFeatures().then((next) => {
      if (live) setFlags(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return flags;
}

/** Catalog buttons, tabs, and menu items stay hidden unless both switches are on. */
export function catalogScreensOn(flags: Pick<FeatureFlags, "catalogLookup" | "catalogAnyHorse">): boolean {
  return flags.catalogLookup && flags.catalogAnyHorse;
}

/** Flags plus whether GET /api/features has answered. Catalog stays off until it does. */
export function useFeatureGate(): { flags: FeatureFlags; ready: boolean } {
  const flags = useFeatures();
  const [ready, setReady] = useState(cache !== null);
  useEffect(() => {
    let live = true;
    loadFeatures().finally(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return { flags, ready };
}
