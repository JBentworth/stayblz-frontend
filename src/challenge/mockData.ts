import { awardedRacePoints, asRaceClass, classMultiplier, fieldBonus, baseFinishPoints, pointBreakdown, purseShare, roundPoints } from "./points";
import { mockActiveQuarter, mockDivisionIsEmpty, mockSeasonIsEmpty, mockStallionsAreEmpty } from "./mockSeason";
import { mockPoolSplit } from "./mockWave";
import { dateInQuarter, daysRemaining, quarterCloseDate, quarterNumber, quartersInYear, yearFromQuarter } from "./quarter";
import { aggregateHorseBoards } from "./standings";
import type {
  ChallengeBadge,
  ChallengeDivision,
  HorseChallengeProfile,
  JockeySilk,
  LastRace,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  NominationStatus,
  PoolSummary,
  RaceClass,
  RaceLogEntry,
  YearPoolSummary,
} from "./types";
import { CHALLENGE_DIVISIONS, YTD_PERIOD, isYtdPeriod } from "./types";
import type { ChallengeBreed } from "./types";

type Track = { code: string; name: string };

const TRACKS: Track[] = [
  { code: "LA", name: "Los Alamitos Race Course" },
  { code: "RP", name: "Remington Park" },
  { code: "LS", name: "Lone Star Park" },
  { code: "HOU", name: "Sam Houston Race Park" },
  { code: "DED", name: "Delta Downs" },
  { code: "EVD", name: "Evangeline Downs" },
  { code: "LAD", name: "Louisiana Downs" },
  { code: "SUN", name: "Sunland Park" },
  { code: "RUI", name: "Ruidoso Downs" },
  { code: "PRM", name: "Prairie Meadows" },
  { code: "CBY", name: "Canterbury Park" },
  { code: "MNR", name: "Mountaineer" },
  { code: "ZIA", name: "Zia Park" },
  { code: "ALB", name: "Albuquerque Downs" },
  { code: "FMT", name: "Fair Meadows" },
  { code: "WRD", name: "Will Rogers Downs" },
  { code: "EMD", name: "Emerald Downs" },
  { code: "ARP", name: "Arapahoe Park" },
];

const SIRES = [
  "First Moonflash",
  "Apollitical Jess",
  "Kiss My Hocks",
  "Tempting Dash",
  "Favorite Cartel",
  "Valiant Hero",
  "Freighttrain B",
  "One Famous Eagle",
  "PYC Paint Your Wagon",
  "Foose",
  "Hes Relentless",
  "FDD Dynasty",
  "The Louisiana Cartel",
  "Jess Good Candy",
  "Walk Thru Fire",
  "Tres Seis",
];

const OWNERS = [
  "Moonflash Racing",
  "Jess Lane Stable",
  "Cartel Bloodstock",
  "Red River Partners",
  "High Desert Ranch",
  "Gulf Coast Quarter Horses",
  "Sooner State Stable",
  "Painted Sky Racing",
];

const BREEDERS = [
  "Lazy E Ranch",
  "Royal Vista Equine",
  "6666 Ranch",
  "Burns Ranch",
  "Bob Moore Farms",
  "West Texas Breeders",
];

const TRAINERS = ["Toby Keeton", "Heath Taylor", "Cody Lambert", "Jack Brooks", "Jose Alvarez", "Leticia Camarillo"];

const JOCKEYS = ["G. Garcia", "R. Ramirez", "F. Calderon", "J. Alvarez", "L. Vivanco", "E. Martinez"];

const FARM_BY_SIRE: Record<string, string> = {
  "First Moonflash": "Lazy E Ranch",
  "Apollitical Jess": "Lazy E Ranch",
  "Kiss My Hocks": "Royal Vista Equine",
  "Tempting Dash": "Royal Vista Equine",
  "Favorite Cartel": "6666 Ranch",
  "Valiant Hero": "6666 Ranch",
  "Freighttrain B": "Burns Ranch",
  "One Famous Eagle": "Burns Ranch",
  "PYC Paint Your Wagon": "Bob Moore Farms",
  Foose: "Bob Moore Farms",
  "Hes Relentless": "West Texas Stallion Station",
  "FDD Dynasty": "West Texas Stallion Station",
  "The Louisiana Cartel": "Louisiana Stallion Station",
  "Jess Good Candy": "Louisiana Stallion Station",
  "Walk Thru Fire": "Sunland Stallion Farm",
  "Tres Seis": "Sunland Stallion Farm",
};

const DAMS = [
  "Jess Sass Me",
  "First Prize Perry",
  "Dash Ta Fame",
  "Corona Cartel Queen",
  "Eyesa Special",
  "This Snow Is Royal",
  "Holland Ease",
  "Separatist Lady",
  "Streakin Sixes",
  "Miss N Meyers",
  "Feature Mr Jess",
  "A Delightful Legacy",
];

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

type SeedHorse = {
  id: string;
  name: string;
  division: ChallengeDivision;
  silk: JockeySilk;
  nomination: NominationStatus;
  sustaining: boolean;
  barn?: boolean;
  rankDelta: number;
  breed?: "QH" | "TB";
  races: Array<{
    track: number;
    date: string;
    raceClass: RaceClass;
    finish: number;
    field: number;
    earnings: number;
    speed?: number;
    dq?: boolean;
  }>;
};

function silkAt(index: number): JockeySilk {
  return SILKS[index % SILKS.length];
}

const SEEDS: SeedHorse[] = [
  // 2YO Colts & Geldings
  { id: "sq-2cg-01", name: "Flashin The Moon", division: "2YO_CG", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 0, date: "2026-10-11", raceClass: "Maiden", finish: 1, field: 9, earnings: 18400, speed: 92 },
    { track: 1, date: "2026-11-08", raceClass: "Allowance", finish: 1, field: 8, earnings: 24600, speed: 96 },
    { track: 0, date: "2026-12-06", raceClass: "Stakes", finish: 1, field: 10, earnings: 82000, speed: 101 },
  ]},
  { id: "sq-2cg-02", name: "Jess A Zoomin", division: "2YO_CG", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 2, date: "2026-10-18", raceClass: "Maiden", finish: 2, field: 10, earnings: 6200, speed: 88 },
    { track: 3, date: "2026-11-15", raceClass: "Allowance", finish: 1, field: 9, earnings: 22100, speed: 94 },
    { track: 1, date: "2026-12-13", raceClass: "Stakes", finish: 2, field: 9, earnings: 28000, speed: 97 },
  ]},
  { id: "sq-2cg-03", name: "Hecks Yeah", division: "2YO_CG", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 4, date: "2026-10-24", raceClass: "Maiden", finish: 1, field: 8, earnings: 15200, speed: 90 },
    { track: 5, date: "2026-11-21", raceClass: "Trial", finish: 2, field: 10, earnings: 18000, speed: 93 },
    { track: 4, date: "2026-12-12", raceClass: "Stakes", finish: 3, field: 10, earnings: 14000, speed: 95 },
  ]},
  { id: "sq-2cg-04", name: "Cartel Quick Dash", division: "2YO_CG", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: 3, races: [
    { track: 6, date: "2026-10-17", raceClass: "Maiden", finish: 1, field: 9, earnings: 16800, speed: 89 },
    { track: 7, date: "2026-11-14", raceClass: "Allowance", finish: 3, field: 8, earnings: 5400, speed: 91 },
    { track: 6, date: "2026-12-05", raceClass: "Allowance", finish: 1, field: 9, earnings: 19800, speed: 94 },
  ]},
  { id: "sq-2cg-05", name: "Valiant Dynasty", division: "2YO_CG", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: -2, races: [
    { track: 8, date: "2026-10-31", raceClass: "Maiden", finish: 3, field: 10, earnings: 3100, speed: 86 },
    { track: 8, date: "2026-11-22", raceClass: "Allowance", finish: 1, field: 8, earnings: 21000, speed: 93 },
    { track: 12, date: "2026-12-14", raceClass: "Stakes", finish: 4, field: 9, earnings: 7200, speed: 92 },
  ]},
  { id: "sq-2cg-06", name: "Freighttrain Corona", division: "2YO_CG", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 9, date: "2026-10-10", raceClass: "Maiden", finish: 1, field: 7, earnings: 14100, speed: 87 },
    { track: 10, date: "2026-11-07", raceClass: "Claiming", finish: 2, field: 8, earnings: 4800, speed: 88 },
    { track: 9, date: "2026-12-04", raceClass: "Allowance", finish: 2, field: 9, earnings: 7600, speed: 90 },
  ]},
  { id: "sq-2cg-07", name: "Famous Ivory", division: "2YO_CG", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 11, date: "2026-10-25", raceClass: "Maiden", finish: 2, field: 9, earnings: 5100, speed: 85 },
    { track: 13, date: "2026-11-28", raceClass: "Allowance", finish: 1, field: 8, earnings: 17600, speed: 91 },
  ]},
  { id: "sq-2cg-08", name: "Paint Me First", division: "2YO_CG", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 4, races: [
    { track: 14, date: "2026-11-01", raceClass: "Maiden", finish: 1, field: 8, earnings: 13200, speed: 88 },
    { track: 15, date: "2026-12-07", raceClass: "Allowance", finish: 3, field: 9, earnings: 4900, speed: 89 },
  ]},
  { id: "sq-2cg-09", name: "Relentless Fire", division: "2YO_CG", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: -3, races: [
    { track: 16, date: "2026-10-19", raceClass: "Maiden", finish: 4, field: 10, earnings: 1800, speed: 82 },
    { track: 0, date: "2026-11-16", raceClass: "Maiden", finish: 1, field: 9, earnings: 15900, speed: 90 },
    { track: 1, date: "2026-12-11", raceClass: "Allowance", finish: 5, field: 8, earnings: 1200, speed: 86 },
  ]},
  { id: "sq-2cg-10", name: "Senator Jess", division: "2YO_CG", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 2, date: "2026-10-26", raceClass: "Maiden", finish: 1, field: 8, earnings: 14800, speed: 87 },
    { track: 3, date: "2026-12-01", raceClass: "Claiming", finish: 3, field: 9, earnings: 2700, speed: 84 },
  ]},
  { id: "sq-2cg-11", name: "Foose Cartel", division: "2YO_CG", silk: silkAt(2), nomination: "eligible", sustaining: true, barn: true, rankDelta: 2, races: [
    { track: 5, date: "2026-10-12", raceClass: "Maiden", finish: 3, field: 9, earnings: 2800, speed: 84 },
    { track: 4, date: "2026-11-09", raceClass: "Claiming", finish: 4, field: 8, earnings: 1600, speed: 83 },
    { track: 5, date: "2026-12-08", raceClass: "Allowance", finish: 5, field: 8, earnings: 900, speed: 84 },
  ]},
  { id: "sq-2cg-12", name: "Dynasty On Fire", division: "2YO_CG", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 7, date: "2026-11-02", raceClass: "Maiden", finish: 1, field: 7, earnings: 12900, speed: 86 },
    { track: 8, date: "2026-12-09", raceClass: "Allowance", finish: 6, field: 9, earnings: 0, speed: 83 },
  ]},
  { id: "sq-2cg-13", name: "Tres A Corona", division: "2YO_CG", silk: silkAt(4), nomination: "eligible", sustaining: false, rankDelta: 0, races: [
    { track: 1, date: "2026-10-20", raceClass: "Maiden", finish: 1, field: 9, earnings: 16100, speed: 89 },
    { track: 0, date: "2026-11-18", raceClass: "Allowance", finish: 2, field: 8, earnings: 7200, speed: 91 },
  ]},
  { id: "sq-2cg-14", name: "Louisiana Moon", division: "2YO_CG", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 6, date: "2026-11-23", raceClass: "Maiden", finish: 3, field: 9, earnings: 2800, speed: 83 },
    { track: 4, date: "2026-12-15", raceClass: "Maiden", finish: 2, field: 8, earnings: 4600, speed: 85 },
  ]},
  { id: "sq-2cg-15", name: "Good Candy Man", division: "2YO_CG", silk: silkAt(6), nomination: "pending_reg", sustaining: false, rankDelta: 0, races: [
    { track: 9, date: "2026-12-02", raceClass: "Maiden", finish: 5, field: 10, earnings: 900, speed: 80 },
  ]},
  { id: "sq-2cg-16", name: "Hes A Perry", division: "2YO_CG", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 10, date: "2026-11-30", raceClass: "Maiden", finish: 4, field: 8, earnings: 1600, speed: 81 },
  ]},

  // 2YO Fillies
  { id: "sq-2f-01", name: "Moonflash Delight", division: "2YO_F", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 0, date: "2026-10-12", raceClass: "Maiden", finish: 1, field: 9, earnings: 17600, speed: 91 },
    { track: 1, date: "2026-11-09", raceClass: "Allowance", finish: 1, field: 8, earnings: 23200, speed: 95 },
    { track: 0, date: "2026-12-07", raceClass: "Graded", finish: 1, field: 10, earnings: 125000, speed: 102 },
  ]},
  { id: "sq-2f-02", name: "Jess Sass Dash", division: "2YO_F", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 2, date: "2026-10-19", raceClass: "Maiden", finish: 1, field: 8, earnings: 14900, speed: 89 },
    { track: 3, date: "2026-11-16", raceClass: "Trial", finish: 1, field: 10, earnings: 41000, speed: 96 },
    { track: 1, date: "2026-12-13", raceClass: "Stakes", finish: 3, field: 9, earnings: 16000, speed: 94 },
  ]},
  { id: "sq-2f-03", name: "Tempting Prize", division: "2YO_F", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 4, date: "2026-10-25", raceClass: "Maiden", finish: 2, field: 9, earnings: 5300, speed: 87 },
    { track: 5, date: "2026-11-22", raceClass: "Allowance", finish: 1, field: 8, earnings: 20500, speed: 93 },
    { track: 4, date: "2026-12-12", raceClass: "Stakes", finish: 2, field: 10, earnings: 34000, speed: 96 },
  ]},
  { id: "sq-2f-04", name: "Favorite Eyesa", division: "2YO_F", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 7, date: "2026-10-18", raceClass: "Maiden", finish: 1, field: 8, earnings: 13800, speed: 88 },
    { track: 8, date: "2026-11-21", raceClass: "Allowance", finish: 2, field: 9, earnings: 7100, speed: 90 },
    { track: 7, date: "2026-12-14", raceClass: "Allowance", finish: 1, field: 8, earnings: 18900, speed: 92 },
  ]},
  { id: "sq-2f-05", name: "Royal Heroine", division: "2YO_F", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: -2, races: [
    { track: 8, date: "2026-10-31", raceClass: "Maiden", finish: 1, field: 10, earnings: 16200, speed: 90 },
    { track: 12, date: "2026-11-28", raceClass: "Stakes", finish: 4, field: 9, earnings: 6800, speed: 91 },
  ]},
  { id: "sq-2f-06", name: "Cartel Snow", division: "2YO_F", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 3, races: [
    { track: 9, date: "2026-10-11", raceClass: "Maiden", finish: 3, field: 9, earnings: 2600, speed: 84 },
    { track: 10, date: "2026-11-08", raceClass: "Maiden", finish: 1, field: 8, earnings: 12700, speed: 88 },
    { track: 9, date: "2026-12-05", raceClass: "Allowance", finish: 2, field: 8, earnings: 6400, speed: 89 },
  ]},
  { id: "sq-2f-07", name: "Eagle Feature", division: "2YO_F", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 11, date: "2026-10-26", raceClass: "Maiden", finish: 1, field: 7, earnings: 12100, speed: 86 },
    { track: 13, date: "2026-12-06", raceClass: "Allowance", finish: 3, field: 9, earnings: 4300, speed: 87 },
  ]},
  { id: "sq-2f-08", name: "Painted Dynasty", division: "2YO_F", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 14, date: "2026-11-01", raceClass: "Maiden", finish: 2, field: 8, earnings: 4700, speed: 85 },
    { track: 15, date: "2026-12-07", raceClass: "Allowance", finish: 1, field: 8, earnings: 17100, speed: 90 },
  ]},
  { id: "sq-2f-09", name: "Relentless Holland", division: "2YO_F", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 16, date: "2026-10-20", raceClass: "Maiden", finish: 4, field: 9, earnings: 1500, speed: 82 },
    { track: 0, date: "2026-11-17", raceClass: "Maiden", finish: 1, field: 8, earnings: 14400, speed: 88 },
  ]},
  { id: "sq-2f-10", name: "Candy Separatist", division: "2YO_F", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 2, date: "2026-11-03", raceClass: "Maiden", finish: 1, field: 8, earnings: 13300, speed: 87 },
    { track: 3, date: "2026-12-08", raceClass: "Claiming", finish: 2, field: 9, earnings: 3900, speed: 85 },
  ]},
  { id: "sq-2f-11", name: "Fire N Meyers", division: "2YO_F", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 5, date: "2026-10-13", raceClass: "Maiden", finish: 5, field: 10, earnings: 800, speed: 80 },
    { track: 4, date: "2026-11-10", raceClass: "Maiden", finish: 2, field: 8, earnings: 4500, speed: 84 },
    { track: 5, date: "2026-12-09", raceClass: "Allowance", finish: 4, field: 8, earnings: 1900, speed: 86 },
  ]},
  { id: "sq-2f-12", name: "Louisiana Delight", division: "2YO_F", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: -3, races: [
    { track: 6, date: "2026-11-24", raceClass: "Maiden", finish: 1, field: 7, earnings: 11800, speed: 85 },
  ]},
  { id: "sq-2f-13", name: "Streakin Jess", division: "2YO_F", silk: silkAt(6), nomination: "eligible", sustaining: false, rankDelta: 0, races: [
    { track: 1, date: "2026-10-21", raceClass: "Maiden", finish: 1, field: 9, earnings: 15500, speed: 89 },
    { track: 0, date: "2026-12-01", raceClass: "Allowance", finish: 3, field: 8, earnings: 4100, speed: 88 },
  ]},
  { id: "sq-2f-14", name: "Tres Prize", division: "2YO_F", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 7, date: "2026-12-03", raceClass: "Maiden", finish: 3, field: 9, earnings: 2500, speed: 83 },
  ]},
  { id: "sq-2f-15", name: "Walk Thru Sass", division: "2YO_F", silk: silkAt(0), nomination: "lapsed", sustaining: false, rankDelta: 0, races: [
    { track: 11, date: "2026-11-29", raceClass: "Maiden", finish: 6, field: 9, earnings: 0, speed: 78 },
  ]},

  // 3YO Open
  { id: "sq-3o-01", name: "Apollitical Moon", division: "3YO_OPEN", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 0, date: "2026-10-10", raceClass: "Allowance", finish: 1, field: 8, earnings: 26800, speed: 98 },
    { track: 1, date: "2026-11-07", raceClass: "Stakes", finish: 1, field: 9, earnings: 96000, speed: 103 },
    { track: 0, date: "2026-12-06", raceClass: "Graded", finish: 2, field: 10, earnings: 75000, speed: 104 },
  ]},
  { id: "sq-3o-02", name: "Hocks N Jess", division: "3YO_OPEN", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 2, date: "2026-10-17", raceClass: "Allowance", finish: 1, field: 9, earnings: 24100, speed: 96 },
    { track: 3, date: "2026-11-14", raceClass: "Stakes", finish: 2, field: 8, earnings: 32000, speed: 99 },
    { track: 1, date: "2026-12-13", raceClass: "Stakes", finish: 1, field: 9, earnings: 88000, speed: 101 },
  ]},
  { id: "sq-3o-03", name: "Tempting Eagle", division: "3YO_OPEN", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 4, date: "2026-10-24", raceClass: "Allowance", finish: 2, field: 8, earnings: 8200, speed: 94 },
    { track: 5, date: "2026-11-21", raceClass: "Trial", finish: 1, field: 10, earnings: 52000, speed: 98 },
    { track: 4, date: "2026-12-12", raceClass: "Stakes", finish: 3, field: 9, earnings: 18000, speed: 97 },
  ]},
  { id: "sq-3o-04", name: "Favorite Freight", division: "3YO_OPEN", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 6, date: "2026-10-18", raceClass: "Claiming", finish: 1, field: 8, earnings: 11200, speed: 90 },
    { track: 7, date: "2026-11-15", raceClass: "Allowance", finish: 1, field: 8, earnings: 21400, speed: 94 },
    { track: 6, date: "2026-12-05", raceClass: "Stakes", finish: 4, field: 10, earnings: 9100, speed: 95 },
  ]},
  { id: "sq-3o-05", name: "Valiant Candy", division: "3YO_OPEN", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 8, date: "2026-10-31", raceClass: "Allowance", finish: 1, field: 7, earnings: 19800, speed: 93 },
    { track: 12, date: "2026-11-28", raceClass: "Stakes", finish: 2, field: 9, earnings: 27000, speed: 97 },
  ]},
  { id: "sq-3o-06", name: "Dynasty Cartel", division: "3YO_OPEN", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: -2, races: [
    { track: 9, date: "2026-10-11", raceClass: "Allowance", finish: 3, field: 9, earnings: 5600, speed: 91 },
    { track: 10, date: "2026-11-08", raceClass: "Allowance", finish: 1, field: 8, earnings: 18700, speed: 94 },
    { track: 9, date: "2026-12-04", raceClass: "Allowance", finish: 2, field: 8, earnings: 6900, speed: 93 },
  ]},
  { id: "sq-3o-07", name: "Paint Your Hero", division: "3YO_OPEN", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 3, races: [
    { track: 11, date: "2026-10-25", raceClass: "Claiming", finish: 1, field: 8, earnings: 9800, speed: 89 },
    { track: 13, date: "2026-12-06", raceClass: "Allowance", finish: 1, field: 8, earnings: 17600, speed: 92 },
  ]},
  { id: "sq-3o-08", name: "Foose Fire", division: "3YO_OPEN", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 14, date: "2026-11-01", raceClass: "Allowance", finish: 2, field: 8, earnings: 6400, speed: 90 },
    { track: 15, date: "2026-12-07", raceClass: "Stakes", finish: 5, field: 9, earnings: 4200, speed: 91 },
  ]},
  { id: "sq-3o-09", name: "Relentless Dash", division: "3YO_OPEN", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 16, date: "2026-10-19", raceClass: "Allowance", finish: 4, field: 9, earnings: 2400, speed: 88 },
    { track: 0, date: "2026-11-16", raceClass: "Allowance", finish: 1, field: 8, earnings: 20100, speed: 94 },
  ]},
  { id: "sq-3o-10", name: "Senator Dynasty", division: "3YO_OPEN", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 2, date: "2026-10-26", raceClass: "Claiming", finish: 1, field: 9, earnings: 10400, speed: 88 },
    { track: 3, date: "2026-12-01", raceClass: "Allowance", finish: 3, field: 8, earnings: 4800, speed: 90 },
  ]},
  { id: "sq-3o-11", name: "Louisiana Jess", division: "3YO_OPEN", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 5, date: "2026-10-12", raceClass: "Allowance", finish: 5, field: 8, earnings: 1400, speed: 86 },
    { track: 4, date: "2026-11-09", raceClass: "Allowance", finish: 2, field: 8, earnings: 6100, speed: 90 },
    { track: 5, date: "2026-12-08", raceClass: "Allowance", finish: 3, field: 9, earnings: 3900, speed: 89 },
  ]},
  { id: "sq-3o-12", name: "Walk Thru Corona", division: "3YO_OPEN", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: -2, races: [
    { track: 7, date: "2026-11-02", raceClass: "Claiming", finish: 1, field: 7, earnings: 9100, speed: 87 },
    { track: 8, date: "2026-12-09", raceClass: "Allowance", finish: 6, field: 9, earnings: 0, speed: 85 },
  ]},
  { id: "sq-3o-13", name: "Tres Famous", division: "3YO_OPEN", silk: silkAt(5), nomination: "eligible", sustaining: false, rankDelta: 0, races: [
    { track: 1, date: "2026-10-20", raceClass: "Allowance", finish: 1, field: 8, earnings: 20900, speed: 95 },
    { track: 0, date: "2026-11-18", raceClass: "Stakes", finish: 2, field: 9, earnings: 26000, speed: 97 },
  ]},
  { id: "sq-3o-14", name: "Good Moon Perry", division: "3YO_OPEN", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 6, date: "2026-11-23", raceClass: "Allowance", finish: 4, field: 8, earnings: 2200, speed: 87 },
  ]},
  { id: "sq-3o-15", name: "First Prize Fire", division: "3YO_OPEN", silk: silkAt(7), nomination: "late_buy_in", sustaining: true, rankDelta: 0, races: [
    { track: 9, date: "2026-12-02", raceClass: "Claiming", finish: 2, field: 8, earnings: 3600, speed: 86 },
  ]},

  // Older 3+
  { id: "sq-old-01", name: "Corona Cartel King", division: "OLDER_3PLUS", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 0, date: "2026-10-11", raceClass: "Allowance", finish: 1, field: 8, earnings: 25400, speed: 99 },
    { track: 1, date: "2026-11-08", raceClass: "Stakes", finish: 1, field: 9, earnings: 102000, speed: 105 },
    { track: 0, date: "2026-12-06", raceClass: "Graded", finish: 1, field: 10, earnings: 210000, speed: 108 },
  ]},
  { id: "sq-old-02", name: "Jess Zoomin Bye", division: "OLDER_3PLUS", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 2, date: "2026-10-18", raceClass: "Allowance", finish: 1, field: 8, earnings: 22900, speed: 97 },
    { track: 3, date: "2026-11-15", raceClass: "Stakes", finish: 2, field: 8, earnings: 31000, speed: 100 },
    { track: 1, date: "2026-12-13", raceClass: "Stakes", finish: 2, field: 9, earnings: 36000, speed: 101 },
  ]},
  { id: "sq-old-03", name: "Ivory James Run", division: "OLDER_3PLUS", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 4, date: "2026-10-24", raceClass: "Allowance", finish: 2, field: 9, earnings: 7800, speed: 95 },
    { track: 5, date: "2026-11-21", raceClass: "Stakes", finish: 1, field: 8, earnings: 74000, speed: 100 },
    { track: 4, date: "2026-12-12", raceClass: "Stakes", finish: 3, field: 10, earnings: 17000, speed: 98 },
  ]},
  { id: "sq-old-04", name: "Mr Jess Legacy", division: "OLDER_3PLUS", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 7, date: "2026-10-17", raceClass: "Allowance", finish: 1, field: 7, earnings: 19200, speed: 94 },
    { track: 8, date: "2026-11-14", raceClass: "Allowance", finish: 1, field: 8, earnings: 20800, speed: 96 },
    { track: 7, date: "2026-12-14", raceClass: "Stakes", finish: 4, field: 9, earnings: 8400, speed: 95 },
  ]},
  { id: "sq-old-05", name: "Separatist Hero", division: "OLDER_3PLUS", silk: silkAt(4), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 8, date: "2026-10-31", raceClass: "Claiming", finish: 1, field: 8, earnings: 10800, speed: 91 },
    { track: 12, date: "2026-11-22", raceClass: "Allowance", finish: 1, field: 8, earnings: 18100, speed: 94 },
    { track: 8, date: "2026-12-13", raceClass: "Stakes", finish: 5, field: 9, earnings: 5100, speed: 93 },
  ]},
  { id: "sq-old-06", name: "Feature Cartel", division: "OLDER_3PLUS", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: -2, races: [
    { track: 9, date: "2026-10-10", raceClass: "Allowance", finish: 2, field: 8, earnings: 6700, speed: 92 },
    { track: 10, date: "2026-11-07", raceClass: "Allowance", finish: 1, field: 8, earnings: 17400, speed: 94 },
    { track: 9, date: "2026-12-04", raceClass: "Allowance", finish: 3, field: 9, earnings: 4200, speed: 91 },
  ]},
  { id: "sq-old-07", name: "Holland Dynasty", division: "OLDER_3PLUS", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: 3, races: [
    { track: 11, date: "2026-10-25", raceClass: "Claiming", finish: 1, field: 8, earnings: 9600, speed: 89 },
    { track: 13, date: "2026-12-06", raceClass: "Allowance", finish: 1, field: 7, earnings: 16200, speed: 92 },
  ]},
  { id: "sq-old-08", name: "Streakin Eagle", division: "OLDER_3PLUS", silk: silkAt(7), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 14, date: "2026-11-01", raceClass: "Allowance", finish: 2, field: 8, earnings: 5900, speed: 90 },
    { track: 15, date: "2026-12-07", raceClass: "Allowance", finish: 1, field: 8, earnings: 16900, speed: 93 },
  ]},
  { id: "sq-old-09", name: "Royal Paint", division: "OLDER_3PLUS", silk: silkAt(0), nomination: "eligible", sustaining: true, rankDelta: -1, races: [
    { track: 16, date: "2026-10-19", raceClass: "Allowance", finish: 3, field: 9, earnings: 4100, speed: 89 },
    { track: 0, date: "2026-11-16", raceClass: "Allowance", finish: 2, field: 8, earnings: 7300, speed: 93 },
  ]},
  { id: "sq-old-10", name: "Dash Ta Candy", division: "OLDER_3PLUS", silk: silkAt(1), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 2, date: "2026-10-26", raceClass: "Claiming", finish: 1, field: 8, earnings: 10100, speed: 88 },
    { track: 3, date: "2026-12-01", raceClass: "Allowance", finish: 4, field: 8, earnings: 2300, speed: 89 },
  ]},
  { id: "sq-old-11", name: "Eyesa Freight", division: "OLDER_3PLUS", silk: silkAt(2), nomination: "eligible", sustaining: true, rankDelta: 2, races: [
    { track: 5, date: "2026-10-12", raceClass: "Allowance", finish: 4, field: 9, earnings: 2100, speed: 87 },
    { track: 4, date: "2026-11-09", raceClass: "Allowance", finish: 2, field: 8, earnings: 5800, speed: 90 },
    { track: 5, date: "2026-12-08", raceClass: "Claiming", finish: 1, field: 8, earnings: 9900, speed: 91 },
  ]},
  { id: "sq-old-12", name: "Snow Royal", division: "OLDER_3PLUS", silk: silkAt(3), nomination: "eligible", sustaining: true, rankDelta: -3, races: [
    { track: 6, date: "2026-11-02", raceClass: "Allowance", finish: 1, field: 7, earnings: 15100, speed: 91 },
    { track: 4, date: "2026-12-15", raceClass: "Allowance", finish: 7, field: 9, earnings: 0, speed: 84 },
  ]},
  { id: "sq-old-13", name: "Perry Moonflash", division: "OLDER_3PLUS", silk: silkAt(4), nomination: "eligible", sustaining: false, rankDelta: 0, races: [
    { track: 1, date: "2026-10-20", raceClass: "Stakes", finish: 1, field: 8, earnings: 68000, speed: 99 },
    { track: 0, date: "2026-11-18", raceClass: "Allowance", finish: 1, field: 8, earnings: 21600, speed: 97 },
  ]},
  { id: "sq-old-14", name: "Meyers Cartel", division: "OLDER_3PLUS", silk: silkAt(5), nomination: "eligible", sustaining: true, rankDelta: 1, races: [
    { track: 7, date: "2026-12-03", raceClass: "Claiming", finish: 2, field: 8, earnings: 3400, speed: 86 },
  ]},
  { id: "sq-old-15", name: "Special Tres", division: "OLDER_3PLUS", silk: silkAt(6), nomination: "eligible", sustaining: true, rankDelta: 0, races: [
    { track: 10, date: "2026-11-30", raceClass: "Claiming", finish: 5, field: 9, earnings: 700, speed: 83 },
  ]},

  // Thoroughbreds across every division
  { id: "tb-2cg-01", name: "Flightline Kid", division: "2YO_CG", silk: silkAt(0), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 1, races: [
    { track: 0, date: "2026-10-11", raceClass: "Maiden", finish: 1, field: 9, earnings: 28400, speed: 98 },
    { track: 1, date: "2026-11-08", raceClass: "Allowance", finish: 1, field: 8, earnings: 34600, speed: 101 },
    { track: 0, date: "2026-12-06", raceClass: "Stakes", finish: 2, field: 10, earnings: 42000, speed: 103 },
  ]},
  { id: "tb-2cg-02", name: "Cody Bell", division: "2YO_CG", silk: silkAt(1), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: -1, races: [
    { track: 2, date: "2026-10-18", raceClass: "Maiden", finish: 1, field: 10, earnings: 26200, speed: 96 },
    { track: 3, date: "2026-11-15", raceClass: "Allowance", finish: 2, field: 9, earnings: 12100, speed: 97 },
  ]},
  { id: "tb-2cg-03", name: "Gulfstream Dash", division: "2YO_CG", silk: silkAt(2), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 2, races: [
    { track: 4, date: "2026-10-24", raceClass: "Maiden", finish: 2, field: 8, earnings: 8200, speed: 93 },
    { track: 5, date: "2026-12-12", raceClass: "Allowance", finish: 1, field: 9, earnings: 21800, speed: 98 },
  ]},
  { id: "tb-2cg-04", name: "Keeneland Star", division: "2YO_CG", silk: silkAt(3), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 0, races: [
    { track: 6, date: "2026-11-14", raceClass: "Maiden", finish: 1, field: 8, earnings: 19800, speed: 94 },
  ]},
  { id: "tb-2f-01", name: "Pretty Mischief", division: "2YO_F", silk: silkAt(4), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 1, races: [
    { track: 0, date: "2026-10-12", raceClass: "Maiden", finish: 1, field: 9, earnings: 27600, speed: 97 },
    { track: 1, date: "2026-11-09", raceClass: "Allowance", finish: 1, field: 8, earnings: 33200, speed: 100 },
    { track: 0, date: "2026-12-07", raceClass: "Graded", finish: 1, field: 10, earnings: 145000, speed: 105 },
  ]},
  { id: "tb-2f-02", name: "Tapit Rose", division: "2YO_F", silk: silkAt(5), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: -1, races: [
    { track: 2, date: "2026-10-19", raceClass: "Maiden", finish: 1, field: 8, earnings: 24900, speed: 95 },
    { track: 3, date: "2026-12-13", raceClass: "Stakes", finish: 2, field: 9, earnings: 36000, speed: 99 },
  ]},
  { id: "tb-2f-03", name: "Justify Jewel", division: "2YO_F", silk: silkAt(6), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 2, races: [
    { track: 4, date: "2026-11-22", raceClass: "Maiden", finish: 1, field: 8, earnings: 20500, speed: 94 },
    { track: 4, date: "2026-12-12", raceClass: "Allowance", finish: 3, field: 10, earnings: 7400, speed: 93 },
  ]},
  { id: "tb-2f-04", name: "Into Mischief Lady", division: "2YO_F", silk: silkAt(7), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 0, races: [
    { track: 7, date: "2026-12-14", raceClass: "Maiden", finish: 1, field: 8, earnings: 18900, speed: 92 },
  ]},
  { id: "tb-3o-01", name: "Authentic Run", division: "3YO_OPEN", silk: silkAt(0), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 0, races: [
    { track: 0, date: "2026-10-10", raceClass: "Allowance", finish: 1, field: 8, earnings: 31200, speed: 102 },
    { track: 1, date: "2026-11-07", raceClass: "Stakes", finish: 1, field: 9, earnings: 98000, speed: 106 },
  ]},
  { id: "tb-3o-02", name: "Essential Quality", division: "3YO_OPEN", silk: silkAt(1), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 2, races: [
    { track: 2, date: "2026-10-17", raceClass: "Allowance", finish: 2, field: 9, earnings: 8600, speed: 98 },
    { track: 3, date: "2026-12-05", raceClass: "Stakes", finish: 1, field: 8, earnings: 76000, speed: 104 },
  ]},
  { id: "tb-3o-03", name: "Mandaloun", division: "3YO_OPEN", silk: silkAt(2), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: -2, races: [
    { track: 4, date: "2026-11-21", raceClass: "Allowance", finish: 1, field: 8, earnings: 24500, speed: 99 },
  ]},
  { id: "tb-3o-04", name: "Known Agenda", division: "3YO_OPEN", silk: silkAt(3), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 1, races: [
    { track: 5, date: "2026-12-08", raceClass: "Allowance", finish: 3, field: 9, earnings: 6900, speed: 95 },
  ]},
  { id: "tb-old-01", name: "Flightline", division: "OLDER_3PLUS", silk: silkAt(4), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 0, races: [
    { track: 0, date: "2026-10-12", raceClass: "Stakes", finish: 1, field: 8, earnings: 188000, speed: 110 },
    { track: 1, date: "2026-11-09", raceClass: "Graded", finish: 1, field: 7, earnings: 240000, speed: 112 },
  ]},
  { id: "tb-old-02", name: "Life Is Good", division: "OLDER_3PLUS", silk: silkAt(5), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 1, races: [
    { track: 2, date: "2026-10-19", raceClass: "Stakes", finish: 2, field: 8, earnings: 64000, speed: 105 },
    { track: 3, date: "2026-12-13", raceClass: "Allowance", finish: 1, field: 8, earnings: 28600, speed: 103 },
  ]},
  { id: "tb-old-03", name: "Country Grammer", division: "OLDER_3PLUS", silk: silkAt(6), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: -1, races: [
    { track: 4, date: "2026-11-22", raceClass: "Allowance", finish: 1, field: 8, earnings: 25500, speed: 100 },
  ]},
  { id: "tb-old-04", name: "Hot Rod Charlie", division: "OLDER_3PLUS", silk: silkAt(7), nomination: "eligible", sustaining: true, breed: "TB", rankDelta: 2, races: [
    { track: 5, date: "2026-12-08", raceClass: "Allowance", finish: 2, field: 9, earnings: 9100, speed: 97 },
  ]},
];

function hashName(id: string, list: string[]): string {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n + id.charCodeAt(i) * (i + 3)) % list.length;
  return list[n];
}

function hashInt(id: string, salt: string, mod: number): number {
  let n = 0;
  const source = `${id}:${salt}`;
  for (let i = 0; i < source.length; i++) n = (n + source.charCodeAt(i) * (i + 5)) % 997;
  return n % mod;
}

function raceFromSeed(
  seed: SeedHorse,
  race: SeedHorse["races"][number],
  index: number,
  idPrefix: string,
): RaceLogEntry {
  const eligible = seed.nomination === "eligible" || seed.nomination === "late_buy_in";
  const track = TRACKS[race.track % TRACKS.length];
  const counted = eligible && seed.sustaining && !race.dq;
  const awarded = awardedRacePoints({
    finish: race.finish,
    raceClass: race.raceClass,
    fieldSize: race.field,
    disqualified: race.dq,
    eligible,
    sustainingPaid: seed.sustaining,
  });
  return {
    id: `${idPrefix}-r${index + 1}`,
    trackCode: track.code,
    trackName: track.name,
    date: race.date,
    raceClass: asRaceClass(race.raceClass),
    finishPosition: race.finish,
    fieldSize: race.field,
    officialEarnings: race.earnings,
    speedIndex: race.speed ?? null,
    pointsAwarded: awarded,
    totalPoints: awarded,
    basePoints: baseFinishPoints(race.finish),
    classMultiplier: classMultiplier(race.raceClass),
    fieldBonus: fieldBonus(race.finish, race.field),
    breakdown: pointBreakdown({
      finish: race.finish,
      raceClass: race.raceClass,
      fieldSize: race.field,
      awarded,
    }),
    chartPdfUrl: `https://www.equibase.com/premium/chartEmb.cfm?track=${track.code}&raceDate=${race.date}`,
    replayUrl: `https://www.stayblz-app.com/tv?replay=${seed.id}-${index + 1}`,
    isDisqualified: Boolean(race.dq),
    counted,
  };
}

function raceLogs(seed: SeedHorse): RaceLogEntry[] {
  return seed.races.map((race, index) => raceFromSeed(seed, race, index, seed.id));
}

const EARLIER_CLASSES: RaceClass[] = ["Maiden", "Claiming", "Allowance", "Trial", "Stakes"];

function syntheticQuarterRaces(seed: SeedHorse, quarter: string): RaceLogEntry[] {
  const year = yearFromQuarter(quarter);
  const q = quarterNumber(quarter);
  if (year !== 2026 || q >= 4) return [];
  const count = 1 + hashInt(seed.id, `${quarter}-n`, 2);
  const month = (q - 1) * 3 + 1;
  return Array.from({ length: count }, (_, index) => {
    const finish = 1 + hashInt(seed.id, `${quarter}-f${index}`, 5);
    const field = 8 + hashInt(seed.id, `${quarter}-fld${index}`, 3);
    const raceClass = EARLIER_CLASSES[hashInt(seed.id, `${quarter}-c${index}`, EARLIER_CLASSES.length)];
    const day = 8 + hashInt(seed.id, `${quarter}-d${index}`, 18);
    const date = `${year}-${String(month + (index % 3)).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return raceFromSeed(
      seed,
      {
        track: hashInt(seed.id, `${quarter}-t${index}`, TRACKS.length),
        date,
        raceClass,
        finish,
        field,
        earnings: finish === 1 ? 14000 + q * 1200 : 2800,
        speed: 84 + hashInt(seed.id, `${quarter}-s${index}`, 16),
      },
      index,
      `${seed.id}-${quarter}`,
    );
  });
}

function racesForPeriod(seed: SeedHorse, period: string): RaceLogEntry[] {
  if (isYtdPeriod(period)) {
    const year = yearFromQuarter(mockActiveQuarter());
    return quartersInYear(year, quarterNumber(mockActiveQuarter())).flatMap((quarter) => racesForPeriod(seed, quarter));
  }
  const current = raceLogs(seed).filter((race) => dateInQuarter(race.date, period));
  if (current.length) return current;
  return syntheticQuarterRaces(seed, period);
}

function lastRaceOf(races: RaceLogEntry[]): LastRace | null {
  const last = [...races].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return null;
  return {
    date: last.date,
    trackCode: last.trackCode,
    trackName: last.trackName,
    finishPosition: last.finishPosition,
    raceClass: last.raceClass,
  };
}

function badgesFor(seed: SeedHorse, races: RaceLogEntry[]): ChallengeBadge[] {
  const badges: ChallengeBadge[] = [];
  const wins = races.filter((race) => race.finishPosition === 1 && race.counted).length;
  const recent = [...races].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  if (recent.length >= 2 && recent.every((race) => race.finishPosition <= 2 && race.counted)) badges.push("Hot Streak");
  if (races.some((race) => (race.speedIndex ?? 0) >= 100 && race.counted)) badges.push("Track Record");
  if (races.some((race) => (race.raceClass === "Stakes" || race.raceClass === "Graded") && race.finishPosition === 1 && race.counted)) {
    badges.push("Stakes Winner");
  }
  if (seed.nomination === "eligible" && seed.sustaining) badges.push("Eligible");
  if (!seed.sustaining) badges.push("Pending Sustaining Fee");
  if (wins >= 3 && !badges.includes("Hot Streak")) badges.push("Hot Streak");
  return badges;
}

type Standing = {
  seed: SeedHorse;
  races: RaceLogEntry[];
  points: number;
  starts: number;
  wins: number;
};

function seedBreed(seed: SeedHorse): "QH" | "TB" {
  return seed.breed === "TB" ? "TB" : "QH";
}

function standingsFor(division: ChallengeDivision, period = mockActiveQuarter(), breed?: "all" | "QH" | "TB"): Standing[] {
  return SEEDS.filter((seed) => seed.division === division && (!breed || breed === "all" || seedBreed(seed) === breed))
    .map((seed) => {
      const races = racesForPeriod(seed, period);
      const points = roundPoints(races.reduce((sum, race) => sum + race.pointsAwarded, 0));
      return {
        seed,
        races,
        points,
        starts: races.length,
        wins: races.filter((race) => race.finishPosition === 1 && !race.isDisqualified).length,
      };
    })
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.seed.name.localeCompare(b.seed.name));
}

function attributionFor(horseId: string): Pick<LeaderboardHorse, "ownerName" | "breederName" | "stallionFarmName" | "trainerName" | "jockeyName" | "sireName"> {
  const sireName = hashName(horseId, SIRES);
  return {
    sireName,
    ownerName: hashName(`${horseId}-owner`, OWNERS),
    breederName: hashName(`${horseId}-breeder`, BREEDERS),
    stallionFarmName: FARM_BY_SIRE[sireName] ?? "Farm not listed",
    trainerName: hashName(`${horseId}-trainer`, TRAINERS),
    jockeyName: hashName(`${horseId}-jockey`, JOCKEYS),
  };
}

function toLeaderboardHorse(
  row: Standing,
  rank: number,
  tenthPoints: number,
  nextPoints: number,
  divisionPool: number,
  earned: boolean,
): LeaderboardHorse {
  const last = lastRaceOf(row.races);
  const foalYear = row.seed.division === "2YO_CG" || row.seed.division === "2YO_F" ? 2024 : row.seed.division === "3YO_OPEN" ? 2023 : 2021;
  const sex = row.seed.division === "2YO_F" ? "filly" : row.seed.division === "2YO_CG" ? "gelding" : "horse";
  const projectedPayout = purseShare(rank, divisionPool);
  const attr = attributionFor(row.seed.id);
  return {
    rank,
    rankDelta: row.seed.rankDelta,
    horseId: row.seed.id,
    horseName: row.seed.name,
    sireName: attr.sireName,
    damName: hashName(`${row.seed.id}-dam`, DAMS),
    sex,
    foalYear,
    breed: seedBreed(row.seed),
    totalPoints: row.points,
    starts: row.starts,
    wins: row.wins,
    lastRace: last,
    badges: badgesFor(row.seed, row.races),
    projectedPayout,
    pointsToNextTier: rank === 1 ? 0 : roundPoints(Math.max(0, (rank <= 10 ? nextPoints : tenthPoints) - row.points)),
    eligible: row.seed.nomination === "eligible" && row.seed.sustaining,
    qtrSustainingPaid: row.seed.sustaining,
    ownerName: attr.ownerName,
    breederName: attr.breederName,
    stallionFarmName: attr.stallionFarmName,
    trainerName: attr.trainerName,
    jockeyName: attr.jockeyName,
    earnedPayout: earned ? projectedPayout : 0,
  };
}

const GROSS_INFLOWS = 1_398_000;

const QUARTER_GROSS: Record<string, number> = {
  "2026-Q1": 812_000,
  "2026-Q2": 986_000,
  "2026-Q3": 1_184_000,
  "2026-Q4": GROSS_INFLOWS,
};

function poolForQuarter(quarter: string, breed: ChallengeBreed = "QH"): { grossInflows: number; bonusPool: number; adminReserve: number } {
  const qhGross = QUARTER_GROSS[quarter] ?? GROSS_INFLOWS;
  const grossInflows = breed === "TB" ? Math.round(qhGross * 0.35) : qhGross;
  const split = mockPoolSplit();
  const bonusPool = Math.round(grossInflows * (split.pursePoolSplit / 100));
  return { grossInflows, bonusPool, adminReserve: grossInflows - bonusPool };
}

function mockBreedHorseCount(breed: ChallengeBreed): number {
  return SEEDS.filter((seed) => seedBreed(seed) === breed).length;
}

function mockBreedSlots(breed: ChallengeBreed): number {
  if (mockStallionsAreEmpty()) return 0;
  return breed === "TB" ? 8 : 42;
}

function quarterIsClosed(quarter: string, now = new Date()): boolean {
  return quarterCloseDate(quarter).getTime() <= now.getTime();
}

function quarterBounds(quarter: string): { start: string; end: string } {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarter);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const q = match ? Number(match[2]) : 1;
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const endDate = new Date(Date.UTC(year, endMonth, 0));
  return {
    start: `${year}-${String(startMonth).padStart(2, "0")}-01`,
    end: `${year}-${String(endMonth).padStart(2, "0")}-${String(endDate.getUTCDate()).padStart(2, "0")}`,
  };
}

export function mockPoolSummary(now = new Date(), quarter = mockActiveQuarter(now), breed: ChallengeBreed = "QH"): PoolSummary {
  const resolved = isYtdPeriod(quarter) ? mockActiveQuarter(now) : quarter;
  const bounds = quarterBounds(resolved);
  const closes = quarterCloseDate(resolved);
  const money = poolForQuarter(resolved, breed);
  return {
    breed,
    quarter: resolved,
    grossInflows: money.grossInflows,
    bonusPool: money.bonusPool,
    adminReserve: money.adminReserve,
    pursePoolSplit: mockPoolSplit().pursePoolSplit,
    adminReserveSplit: mockPoolSplit().adminReserveSplit,
    activeStallionSlots: mockBreedSlots(breed),
    maxStallionSlots: 50,
    daysRemaining: daysRemaining(closes, now),
    quarterStartsOn: bounds.start,
    quarterEndsOn: bounds.end,
  };
}

export function mockYearPoolSummary(now = new Date(), period = YTD_PERIOD, breed: ChallengeBreed = "QH"): YearPoolSummary {
  const currentQuarter = mockActiveQuarter(now);
  const year = yearFromQuarter(currentQuarter);
  const quarters = quartersInYear(year, quarterNumber(currentQuarter));
  const included = isYtdPeriod(period) ? quarters : [period];
  const ytd = quarters.reduce(
    (sum, quarter) => {
      const pool = poolForQuarter(quarter, breed);
      const closed = quarterIsClosed(quarter, now);
      return {
        gross: sum.gross + pool.grossInflows,
        bonus: sum.bonus + pool.bonusPool,
        paid: sum.paid + (closed ? pool.bonusPool : 0),
        projected: sum.projected + (closed ? 0 : pool.bonusPool),
      };
    },
    { gross: 0, bonus: 0, paid: 0, projected: 0 },
  );
  const current = mockPoolSummary(now, currentQuarter, breed);
  return {
    breed,
    year,
    period: isYtdPeriod(period) ? YTD_PERIOD : period,
    ytdGrossInflows: ytd.gross,
    ytdBonusPool: ytd.bonus,
    ytdPaidBack: ytd.paid,
    ytdProjectedBack: ytd.projected,
    currentQuarter,
    currentQuarterBonusPool: current.bonusPool,
    currentQuarterGrossInflows: current.grossInflows,
    currentQuarterAdminReserve: current.adminReserve,
    activeNominatedHorses: mockSeasonIsEmpty() ? 0 : mockBreedHorseCount(breed),
    activeStallionSlots: current.activeStallionSlots,
    maxStallionSlots: current.maxStallionSlots,
    daysRemaining: current.daysRemaining,
    quarterStartsOn: current.quarterStartsOn,
    quarterEndsOn: current.quarterEndsOn,
    ownerPayoutPct: 80,
    breederPayoutPct: 10,
    stallionPayoutPct: 10,
    trainerPayoutPct: 0,
    jockeyPayoutPct: 0,
    quartersIncluded: included,
    pursePoolSplit: mockPoolSplit().pursePoolSplit,
    adminReserveSplit: mockPoolSplit().adminReserveSplit,
  };
}

function boardForQuarter(division: ChallengeDivision, quarter: string, now = new Date(), breed?: "all" | "QH" | "TB"): LeaderboardResponse {
  const poolBreed = breed === "TB" ? "TB" : "QH";
  const pool = poolForQuarter(quarter, poolBreed);
  if (mockSeasonIsEmpty() || mockDivisionIsEmpty(division)) return { breed: poolBreed, quarter, division, bonusPool: pool.bonusPool, horses: [] };
  const rows = standingsFor(division, quarter, breed);
  const divisionPool = pool.bonusPool / CHALLENGE_DIVISIONS.length;
  const earned = quarterIsClosed(quarter, now);
  const horses = rows.map((row, index) => {
    const rank = index + 1;
    const nextPoints = index === 0 ? row.points : rows[index - 1].points;
    const tenthPoints = rows[9]?.points ?? rows[rows.length - 1]?.points ?? 0;
    return toLeaderboardHorse(row, rank, tenthPoints, nextPoints, divisionPool, earned);
  });
  return { breed: poolBreed, quarter, division, bonusPool: pool.bonusPool, horses: horses.slice(0, 50) };
}

export function mockLeaderboard(
  division: ChallengeDivision,
  quarter = mockActiveQuarter(),
  now = new Date(),
  breed?: "all" | "QH" | "TB",
): LeaderboardResponse {
  if (isYtdPeriod(quarter)) {
    const active = mockActiveQuarter(now);
    const year = yearFromQuarter(active);
    const quarters = quartersInYear(year, quarterNumber(active));
    const horses = mockSeasonIsEmpty()
      ? []
      : aggregateHorseBoards(quarters.map((item) => boardForQuarter(division, item, now, breed).horses));
    const poolBreed = breed === "TB" ? "TB" : "QH";
    const ytdPool = quarters.reduce((sum, item) => sum + poolForQuarter(item, poolBreed).bonusPool, 0);
    return { breed: poolBreed, quarter: YTD_PERIOD, division, bonusPool: ytdPool, horses: horses.slice(0, 50) };
  }
  return boardForQuarter(division, quarter, now, breed);
}

export function mockMyBarn(quarter = mockActiveQuarter()): MyBarnResponse {
  const period = isYtdPeriod(quarter) ? mockActiveQuarter() : quarter;
  if (mockSeasonIsEmpty()) {
    return {
      quarter: period,
      top: null,
      divisions: CHALLENGE_DIVISIONS.map((division) => ({
        division,
        horseId: null,
        horseName: null,
        rank: null,
        totalPoints: 0,
        pointsNeededForTop10: null,
        pointsToNextTier: null,
      })),
    };
  }
  const divisions = CHALLENGE_DIVISIONS.map((division) => {
    const barnSeed = SEEDS.find((seed) => seed.barn && seed.division === division);
    if (!barnSeed) {
      return {
        division,
        horseId: null,
        horseName: null,
        rank: null,
        totalPoints: 0,
        pointsNeededForTop10: null,
        pointsToNextTier: null,
      };
    }
    const barnRows = standingsFor(division, period);
    const barnIndex = barnRows.findIndex((row) => row.seed.id === barnSeed.id);
    const barn = barnRows[barnIndex];
    const tenth = barnRows[9]?.points ?? 0;
    const nextPoints = barnIndex <= 0 ? barn.points : barnRows[barnIndex - 1].points;
    return {
      division,
      horseId: barn.seed.id,
      horseName: barn.seed.name,
      rank: barnIndex + 1,
      totalPoints: barn.points,
      pointsNeededForTop10: barnIndex < 10 ? 0 : roundPoints(Math.max(0, tenth - barn.points + 0.1)),
      pointsToNextTier: barnIndex <= 0 ? 0 : roundPoints(Math.max(0, nextPoints - barn.points)),
    };
  });
  const ranked = divisions.filter((row) => row.rank != null).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  return { quarter: period, top: ranked[0] ?? null, divisions };
}

export function mockHorseProfile(horseId: string, quarter = mockActiveQuarter()): HorseChallengeProfile | null {
  if (mockSeasonIsEmpty()) return null;
  const seed = SEEDS.find((item) => item.id === horseId);
  if (!seed) return null;
  const board = mockLeaderboard(seed.division, quarter);
  const row = board.horses.find((horse) => horse.horseId === horseId);
  const races = racesForPeriod(seed, quarter).sort((a, b) => b.date.localeCompare(a.date));
  const attr = attributionFor(seed.id);
  return {
    horseId: seed.id,
    horseName: seed.name,
    sireName: attr.sireName,
    damName: hashName(`${seed.id}-dam`, DAMS),
    quarter,
    division: seed.division,
    rank: row?.rank ?? null,
    totalPoints: row?.totalPoints ?? roundPoints(races.reduce((sum, race) => sum + race.pointsAwarded, 0)),
    starts: races.length,
    wins: races.filter((race) => race.finishPosition === 1 && !race.isDisqualified).length,
    badges: row?.badges ?? badgesFor(seed, races),
    projectedPayout: row?.projectedPayout ?? 0,
    pointsToNextTier: row?.pointsToNextTier ?? 0,
    eligible: seed.nomination === "eligible" && seed.sustaining,
    nominationFeePaid: seed.nomination !== "pending_reg",
    qtrSustainingPaid: seed.sustaining,
    nominationStatus: seed.nomination,
    races,
    ownerName: attr.ownerName,
    breederName: attr.breederName,
    stallionFarmName: attr.stallionFarmName,
  };
}

export function mockHorseCount(): number {
  return SEEDS.length;
}
