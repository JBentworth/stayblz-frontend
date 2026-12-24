/** Supreme Q Racing Challenge — typed contract for pool-summary, leaderboard, and horse profile. */

export const CHALLENGE_DIVISIONS = ["2YO_CG", "2YO_F", "3YO_OPEN", "OLDER_3PLUS"] as const;
export type ChallengeDivision = (typeof CHALLENGE_DIVISIONS)[number];

export const DIVISION_LABELS: Record<ChallengeDivision, string> = {
  "2YO_CG": "2YO C&G",
  "2YO_F": "2YO Fillies",
  "3YO_OPEN": "3YO Open",
  OLDER_3PLUS: "Older 3+",
};

export const RACE_CLASSES = ["Maiden", "Claiming", "Allowance", "Trial", "Stakes", "Graded"] as const;
export type RaceClass = (typeof RACE_CLASSES)[number];

export const CHALLENGE_BADGES = [
  "Hot Streak",
  "Track Record",
  "Stakes Winner",
  "Eligible",
  "Pending Sustaining Fee",
] as const;
export type ChallengeBadge = (typeof CHALLENGE_BADGES)[number];

export type NominationStatus = "pending_reg" | "eligible" | "lapsed" | "late_buy_in";

export type JockeySilk = {
  primary: string;
  secondary: string;
  pattern: "solid" | "halves" | "stripes" | "sash" | "hoops";
};

export type LastRace = {
  track_code: string;
  track_name: string;
  race_date: string;
  race_class: string;
  finish_position: number;
};

export type PoolSummary = {
  quarter: string;
  quarter_label: string;
  quarter_closes_at: string;
  days_remaining: number;
  gross_inflows: number;
  bonus_pool: number;
  admin_reserve: number;
  purse_pool_split: number;
  admin_reserve_split: number;
  active_stallion_slots: number;
  max_stallion_slots: number;
};

export type LeaderboardHorse = {
  horse_id: string;
  name: string;
  sire: string;
  dam: string;
  rank: number;
  rank_delta: number;
  total_points: number;
  starts: number;
  wins: number;
  last_race: LastRace | null;
  last_win_track: string | null;
  badges: ChallengeBadge[];
  projected_payout: number;
  points_to_next_tier: number;
  silk: JockeySilk;
  nomination_status: NominationStatus;
  qtr_sustaining_paid: boolean;
};

export type MyBarnStanding = {
  horse_id: string;
  name: string;
  rank: number;
  total_points: number;
  points_needed_for_top_10: number;
  division: ChallengeDivision;
};

export type LeaderboardResponse = {
  quarter: string;
  division: ChallengeDivision;
  horses: LeaderboardHorse[];
  my_barn: MyBarnStanding | null;
};

export type RaceLogEntry = {
  id: string;
  track_code: string;
  track_name: string;
  race_date: string;
  race_class: RaceClass;
  finish_position: number;
  field_size: number;
  official_earnings: number;
  speed_index: number | null;
  points_awarded: number;
  base_points: number;
  class_multiplier: number;
  field_bonus: number;
  breakdown: string;
  chart_pdf_url: string | null;
  replay_url: string | null;
  is_disqualified: boolean;
  counted: boolean;
};

export type HorseChallengeProfile = {
  horse_id: string;
  name: string;
  sire: string;
  dam: string;
  quarter: string;
  division: ChallengeDivision;
  rank: number | null;
  total_points: number;
  starts: number;
  wins: number;
  badges: ChallengeBadge[];
  projected_payout: number;
  points_to_next_tier: number;
  silk: JockeySilk;
  nomination_status: NominationStatus;
  qtr_sustaining_paid: boolean;
  races: RaceLogEntry[];
};

export function isChallengeDivision(value: string | null | undefined): value is ChallengeDivision {
  return !!value && (CHALLENGE_DIVISIONS as readonly string[]).includes(value);
}
