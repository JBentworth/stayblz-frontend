import type { StakeWindow } from "./stakeWindow";

/** Upcoming is the default. Past is the ran and closed list. */
export default function StakeWindowToggle({
  value,
  onChange,
}: {
  value: StakeWindow;
  onChange: (next: StakeWindow) => void;
}) {
  return (
    <div className="nom-breed nom-window" role="group" aria-label="Upcoming or past stakes">
      <button type="button" className="nom-chip" aria-pressed={value === "upcoming"} onClick={() => onChange("upcoming")}>
        Upcoming
      </button>
      <button type="button" className="nom-chip" aria-pressed={value === "past"} onClick={() => onChange("past")}>
        Past
      </button>
    </div>
  );
}
