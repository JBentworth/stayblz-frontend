import type { ReactNode } from "react";
import { useFeatureGate } from "../features/flags";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import type { GroupCard } from "./api";

export function HorsemenGate({ children }: { children: ReactNode }) {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <PageLoading />;
  if (!flags.horsemenHub) return <StatusPage kind="not-found" />;
  return children;
}

export function FilterChip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return <button type="button" className="hh-chip" aria-pressed={pressed} onClick={onClick}>{label}</button>;
}

export function groupStatus(group: GroupCard) {
  if (group.membership?.status === "pending") return { label: "Waiting", tone: "is-waiting" };
  if (group.membership?.status === "active") return { label: "Joined", tone: "is-joined" };
  if (group.visibility === "private") return { label: "Private", tone: "is-private" };
  return { label: "Open", tone: "is-open" };
}
