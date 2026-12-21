import type { ReactNode } from "react";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import { useFeatureGate } from "../features/flags";

/** Stall rentals stay hidden, as not found, unless the server flag is on. */
export function StallRentalsOn({ children }: { children: ReactNode }) {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <PageLoading />;
  if (!flags.stallRentals) return <StatusPage kind="not-found" />;
  return children;
}
