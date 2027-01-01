/** Virtual Stable follows mixed into My horses. They are not owned community profiles. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type FollowedHorseCard = {
  id?: string | null;
  following?: boolean | null;
  virtual?: boolean | null;
  virtualHorseId?: string | null;
  source?: string | null;
  profilePath?: string | null;
  mine?: boolean | null;
  raceData?: { name?: string | null; code?: string | null } | null;
};

/** True for a race-data follow, including the live list that still marks those rows mine. */
export function isFollowedHorse(horse: FollowedHorseCard | null | undefined): boolean {
  if (!horse) return false;
  if (horse.following === true) return true;
  if (horse.virtual === true) return true;
  if (typeof horse.virtualHorseId === "string" && horse.virtualHorseId.trim()) return true;
  const source = String(horse.source ?? "").trim().toLowerCase();
  return Boolean(source) && source !== "owner";
}

function safeProfilePath(value: string | null | undefined): string {
  const path = String(value ?? "").trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("://")) return "";
  return path;
}

/** Public horse page for a follow. Falls back to /h/<virtualId> until the list sends profilePath. */
export function followedHorsePath(horse: FollowedHorseCard): string {
  const given = safeProfilePath(horse.profilePath);
  if (given) return given;
  const code = horse.raceData?.code === "harness" || horse.raceData?.code === "gallops" ? horse.raceData.code : "";
  const name = String(horse.raceData?.name ?? "").trim();
  if (code && name) return `/h/${encodeURIComponent(`${code}|${name}`)}`;
  const id = String(horse.virtualHorseId || horse.id || "").trim();
  return id ? `/h/${encodeURIComponent(id)}` : "/account/horses";
}

export function isVirtualHorseId(id: string | null | undefined): boolean {
  return UUID.test(String(id ?? "").trim());
}
