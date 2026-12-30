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

export function Segmented({ label, value, options, onChange, className }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string }) {
  return (
    <div className={className ? `hh-seg ${className}` : "hh-seg"} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Picker({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <label className="hh-field">{label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function groupStatus(group: GroupCard) {
  if (group.membership?.status === "pending") return { label: "Waiting", tone: "is-waiting" };
  if (group.membership?.status === "active") return { label: "Joined", tone: "is-joined" };
  if (group.visibility === "private") return { label: "Private", tone: "is-private" };
  return { label: "Open", tone: "is-open" };
}
