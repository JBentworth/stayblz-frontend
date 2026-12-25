import { roundPoints } from "./points";
import type { ConnectionStanding, LeaderboardHorse } from "./types";

export type AttributedHorse = LeaderboardHorse & {
  ownerName?: string;
  breederName?: string;
  stallionFarmName?: string;
  earnedPayout?: number;
};

function slug(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
}

function ownerKey(horse: AttributedHorse): { id: string; name: string } {
  const name = horse.ownerName?.trim();
  if (name) return { id: `owner:${slug(name)}`, name };
  return { id: `owner-horse:${horse.horseId}`, name: `Owner of ${horse.horseName}` };
}

function stallionKey(horse: AttributedHorse): { id: string; name: string } {
  const name = horse.sireName?.trim() || "Stallion not listed";
  return { id: `stallion:${slug(name)}`, name };
}

function farmKey(horse: AttributedHorse): { id: string; name: string } {
  const farm = horse.stallionFarmName?.trim();
  if (farm) return { id: `farm:${slug(farm)}`, name: farm };
  const sire = horse.sireName?.trim();
  if (sire) return { id: `farm-sire:${slug(sire)}`, name: `${sire} (farm not listed)` };
  return { id: "farm:unknown", name: "Farm not listed" };
}

function breederKey(horse: AttributedHorse): { id: string; name: string } {
  const name = horse.breederName?.trim();
  if (name) return { id: `breeder:${slug(name)}`, name };
  return { id: `breeder-horse:${horse.horseId}`, name: `Breeder of ${horse.horseName}` };
}

function rankRollups(rows: Omit<ConnectionStanding, "rank">[]): ConnectionStanding[] {
  return rows
    .sort((a, b) => b.totalPoints - a.totalPoints || b.wins - a.wins || a.name.localeCompare(b.name))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function rollupBy(
  horses: AttributedHorse[],
  keyOf: (horse: AttributedHorse) => { id: string; name: string },
  subtitleOf: (group: AttributedHorse[]) => string,
): ConnectionStanding[] {
  const groups = new Map<string, { name: string; horses: AttributedHorse[] }>();
  for (const horse of horses) {
    const key = keyOf(horse);
    const existing = groups.get(key.id);
    if (existing) existing.horses.push(horse);
    else groups.set(key.id, { name: key.name, horses: [horse] });
  }
  return rankRollups(
    [...groups.entries()].map(([id, group]) => ({
      id,
      name: group.name,
      subtitle: subtitleOf(group.horses),
      horseCount: group.horses.length,
      starts: group.horses.reduce((sum, horse) => sum + horse.starts, 0),
      wins: group.horses.reduce((sum, horse) => sum + horse.wins, 0),
      totalPoints: roundPoints(group.horses.reduce((sum, horse) => sum + horse.totalPoints, 0)),
      projectedPayout: Math.round(group.horses.reduce((sum, horse) => sum + horse.projectedPayout, 0) * 100) / 100,
      earnedPayout: Math.round(group.horses.reduce((sum, horse) => sum + (horse.earnedPayout ?? 0), 0) * 100) / 100,
      breed: sharedBreed(group.horses),
    })),
  );
}

function sharedBreed(horses: AttributedHorse[]): LeaderboardHorse["breed"] {
  const breeds = [...new Set(horses.map((horse) => horse.breed).filter(Boolean))];
  return breeds.length === 1 ? breeds[0] : "";
}

export function rollupOwners(horses: AttributedHorse[]): ConnectionStanding[] {
  return rollupBy(horses, ownerKey, (group) => {
    const names = group.map((horse) => horse.horseName);
    return names.length <= 2 ? names.join(" · ") : `${names.slice(0, 2).join(" · ")} +${names.length - 2}`;
  });
}

export function rollupStallions(horses: AttributedHorse[]): ConnectionStanding[] {
  return rollupBy(horses, stallionKey, (group) => {
    const farm = group.find((horse) => horse.stallionFarmName?.trim())?.stallionFarmName?.trim();
    const progeny = `${group.length} nominated ${group.length === 1 ? "horse" : "horses"}`;
    return farm ? `${farm} · ${progeny}` : progeny;
  });
}

export function rollupFarms(horses: AttributedHorse[]): ConnectionStanding[] {
  return rollupBy(horses, farmKey, (group) => {
    const sires = [...new Set(group.map((horse) => horse.sireName).filter(Boolean))];
    const stallionBit = `${sires.length} ${sires.length === 1 ? "stallion" : "stallions"}`;
    return `${stallionBit} · ${group.length} nominated ${group.length === 1 ? "horse" : "horses"}`;
  });
}

function shareOf(amount: number, pct: number): number {
  return Math.round(amount * (pct / 100) * 100) / 100;
}

/** Breeders roll up like owners, with the 10% breeder share of each horse award. */
export function rollupBreeders(horses: AttributedHorse[], breederSharePct = 10): ConnectionStanding[] {
  return rollupBy(horses, breederKey, (group) => {
    const names = group.map((horse) => horse.horseName);
    return names.length <= 2 ? names.join(" · ") : `${names.slice(0, 2).join(" · ")} +${names.length - 2}`;
  }).map((row) => ({
    ...row,
    projectedPayout: shareOf(row.projectedPayout, breederSharePct),
    earnedPayout: shareOf(row.earnedPayout, breederSharePct),
  }));
}

export function matchesStandingsQuery(query: string, fields: Array<string | null | undefined>): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}

export function filterLeaderboardHorses(horses: AttributedHorse[], query: string): AttributedHorse[] {
  return horses.filter((horse) =>
    matchesStandingsQuery(query, [
      horse.horseName,
      horse.ownerName,
      horse.breederName,
      horse.sireName,
      horse.stallionFarmName,
      horse.damName,
      horse.breed,
    ]),
  );
}

export function rankNationwideHorses(horses: LeaderboardHorse[]): LeaderboardHorse[] {
  const ranked = [...horses].sort(
    (a, b) => b.totalPoints - a.totalPoints || b.wins - a.wins || a.horseName.localeCompare(b.horseName),
  );
  return ranked.map((horse, index) => ({ ...horse, rank: index + 1 }));
}

export function filterConnectionStandings(rows: ConnectionStanding[], query: string): ConnectionStanding[] {
  return rows.filter((row) => matchesStandingsQuery(query, [row.name, row.subtitle]));
}

function laterRace(a: LeaderboardHorse["lastRace"], b: LeaderboardHorse["lastRace"]): LeaderboardHorse["lastRace"] {
  if (!a) return b;
  if (!b) return a;
  return b.date.localeCompare(a.date) >= 0 ? b : a;
}

/** Merge quarterly horse boards into one year-to-date board, ranked by points. */
export function aggregateHorseBoards(boards: LeaderboardHorse[][]): LeaderboardHorse[] {
  const merged = new Map<string, LeaderboardHorse>();
  for (const horses of boards) {
    for (const horse of horses) {
      const prior = merged.get(horse.horseId);
      if (!prior) {
        merged.set(horse.horseId, { ...horse });
        continue;
      }
      merged.set(horse.horseId, {
        ...prior,
        totalPoints: roundPoints(prior.totalPoints + horse.totalPoints),
        starts: prior.starts + horse.starts,
        wins: prior.wins + horse.wins,
        projectedPayout: Math.round((prior.projectedPayout + horse.projectedPayout) * 100) / 100,
        earnedPayout: Math.round(((prior.earnedPayout ?? 0) + (horse.earnedPayout ?? 0)) * 100) / 100,
        lastRace: laterRace(prior.lastRace, horse.lastRace),
        rankDelta: horse.rankDelta,
        badges: [...new Set([...prior.badges, ...horse.badges])],
        ownerName: prior.ownerName || horse.ownerName,
        breederName: prior.breederName || horse.breederName,
        stallionFarmName: prior.stallionFarmName || horse.stallionFarmName,
        trainerName: prior.trainerName || horse.trainerName,
        jockeyName: prior.jockeyName || horse.jockeyName,
        eligible: prior.eligible || horse.eligible,
        qtrSustainingPaid: prior.qtrSustainingPaid || horse.qtrSustainingPaid,
      });
    }
  }
  const ranked = [...merged.values()].sort(
    (a, b) => b.totalPoints - a.totalPoints || b.wins - a.wins || a.horseName.localeCompare(b.horseName),
  );
  return ranked.map((horse, index) => {
    const rank = index + 1;
    const nextPoints = index === 0 ? horse.totalPoints : ranked[index - 1].totalPoints;
    const tenthPoints = ranked[9]?.totalPoints ?? ranked[ranked.length - 1]?.totalPoints ?? 0;
    return {
      ...horse,
      rank,
      pointsToNextTier: rank === 1 ? 0 : roundPoints(Math.max(0, (rank <= 10 ? nextPoints : tenthPoints) - horse.totalPoints)),
    };
  });
}

export function industrySplit(bonusPool: number, pct: { owner: number; breeder: number; stallion: number; trainer: number; jockey: number }) {
  const share = (value: number) => Math.round(bonusPool * (value / 100) * 100) / 100;
  return {
    owner: share(pct.owner),
    breeder: share(pct.breeder),
    stallion: share(pct.stallion),
    trainer: share(pct.trainer),
    jockey: share(pct.jockey),
  };
}
