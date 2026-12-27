import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import { lastKnownFeatures, useFeatureGate } from "../features/flags";
import { nominationsApi } from "./api";
import { prefetchRouteData } from "../routeDataPrefetch";

const BREED_KEY = "stayblz.nominations.breed";

function storedBreed(): "quarter_horse" | "thoroughbred" {
  try {
    const stored = localStorage.getItem(BREED_KEY);
    if (stored === "thoroughbred" || stored === "quarter_horse") return stored;
  } catch {
    /* Default breed is enough to start the shop list. */
  }
  return "quarter_horse";
}

/** Start shop race and filter reads while feature flags are still in flight. */
function prefetchNominations() {
  prefetchRouteData("/nominations");
  void nominationsApi.races({ breed: storedBreed(), limit: 100, offset: 0 }).catch(() => undefined);
  void nominationsApi.filters(storedBreed()).catch(() => undefined);
}

function nominationsAllowed(flagsOn: boolean, settled: boolean): boolean | null {
  const known = lastKnownFeatures();
  if (known && !known.nominationsCalendar) return false;
  if (flagsOn) return true;
  if (settled) return flagsOn;
  if (known?.nominationsCalendar) return true;
  return null;
}

/** Signed-in pages. Hidden, as not found, unless the nominations flag is on. */
export function NominationsOn({ children }: { children: ReactNode }) {
  const { flags, settled } = useFeatureGate();
  const allowed = nominationsAllowed(flags.nominationsCalendar, settled);
  useEffect(() => {
    prefetchNominations();
  }, []);
  if (allowed === false) return <StatusPage kind="not-found" />;
  if (allowed === null) return <PageLoading />;
  return children;
}

/** Mail a nomination. Hidden unless the calendar is on and nominationMail is true. */
export function MailOn({ children }: { children: ReactNode }) {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <PageLoading />;
  if (!flags.nominationsCalendar || !flags.nominationMail) return <StatusPage kind="not-found" />;
  return children;
}

/** Check-kit pay flow. Hidden unless both the calendar and FEATURE_NOMINATION_PAY are on. */
export function PayOn({ children }: { children: ReactNode }) {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <PageLoading />;
  if (!flags.nominationsCalendar || !flags.nominationPay) return <StatusPage kind="not-found" />;
  return children;
}

/** Signed-out visitors get a sign-in prompt when the flag is on, and not-found when it is off. */
export function NominationsSignedOut() {
  const { flags, ready } = useFeatureGate();
  const location = useLocation();
  if (!ready) return <PageLoading standalone />;
  if (!flags.nominationsCalendar) return <StatusPage kind="not-found" standalone />;
  return (
    <Navigate
      to="/login"
      replace
      state={{ destination: `${location.pathname}${location.search}`, intent: "see nomination deadlines" }}
    />
  );
}
