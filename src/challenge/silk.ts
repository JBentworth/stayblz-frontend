import type { JockeySilk } from "./types";

const SILKS: JockeySilk[] = [
  { primary: "#10B981", secondary: "#F8FAFC", pattern: "sash" },
  { primary: "#F59E0B", secondary: "#0B0F17", pattern: "halves" },
  { primary: "#38BDF8", secondary: "#F8FAFC", pattern: "hoops" },
  { primary: "#EF4444", secondary: "#F8FAFC", pattern: "stripes" },
  { primary: "#8B5CF6", secondary: "#FDE68A", pattern: "solid" },
  { primary: "#F97316", secondary: "#0B0F17", pattern: "sash" },
  { primary: "#14B8A6", secondary: "#F59E0B", pattern: "halves" },
  { primary: "#E11D48", secondary: "#38BDF8", pattern: "hoops" },
];

/** Backend leaderboard rows do not include silks, so the board derives a stable color from horseId. */
export function silkFor(horseId: string): JockeySilk {
  let n = 0;
  for (let i = 0; i < horseId.length; i++) n = (n + horseId.charCodeAt(i) * (i + 1)) % SILKS.length;
  return SILKS[n];
}
