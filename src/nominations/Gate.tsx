import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import { useFeatureGate } from "../features/flags";

/** Signed-in pages. Hidden, as not found, unless the nominations flag is on. */
export function NominationsOn({ children }: { children: ReactNode }) {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <PageLoading />;
  if (!flags.nominationsCalendar) return <StatusPage kind="not-found" />;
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
