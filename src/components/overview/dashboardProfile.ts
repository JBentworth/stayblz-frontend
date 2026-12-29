import type { User } from "../../types";
import { roleLabelFor } from "../account/communityRoles";

export type DashPersona = "owner" | "trainer" | "breeder" | "bloodstock" | "fan" | "admin" | "new";

export type DashSectionId =
  | "your-horses"
  | "racing-desk"
  | "nominations"
  | "claim-game"
  | "workouts"
  | "breeding"
  | "ai-tools"
  | "stakes"
  | "leaderboard"
  | "in-form"
  | "my-racing"
  | "racing-notes";

const OWNER = new Set(["owner", "syndicate"]);
const TRAINER = new Set(["trainer", "assistant_trainer", "jockey", "apprentice", "exercise_rider", "jockey_agent", "staff"]);
const BREEDER = new Set(["breeder"]);
const BLOODSTOCK = new Set(["bloodstock"]);

function rolesOf(user: User | null): string[] {
  const primary = user?.profile?.racingRole?.trim() ?? "";
  const extras = user?.profile?.communityRoles ?? [];
  return [primary, ...extras].map((role) => role.trim()).filter(Boolean);
}

export function personasFor(user: User | null): DashPersona[] {
  const found: DashPersona[] = [];
  const add = (persona: DashPersona) => {
    if (!found.includes(persona)) found.push(persona);
  };
  if (user?.role === "admin" || user?.role === "superadmin" || user?.platformRole === "admin" || user?.platformRole === "superadmin") add("admin");
  for (const role of rolesOf(user)) {
    if (OWNER.has(role)) add("owner");
    else if (TRAINER.has(role)) add("trainer");
    else if (BREEDER.has(role)) add("breeder");
    else if (BLOODSTOCK.has(role)) add("bloodstock");
    else add("fan");
  }
  if (!found.length) add(user?.profile?.racingRole ? "fan" : "new");
  return found;
}

export function primaryPersona(user: User | null): DashPersona {
  return personasFor(user)[0] ?? "new";
}

export function personaLabel(user: User | null, dedupe = false): string {
  const personas = personasFor(user);
  if (personas.includes("admin") && personas.length === 1) return "Admin";
  const labels = rolesOf(user).map((role) => roleLabelFor(role)).filter(Boolean);
  const shown = dedupe
    ? labels.filter((label, index) => labels.findIndex((item) => item.toLowerCase() === label.toLowerCase()) === index)
    : labels;
  if (shown.length) return shown.slice(0, 3).join(" · ");
  return "New to Stayblz";
}

export function overviewLead(user: User | null): string {
  const personas = personasFor(user);
  if (personas.includes("trainer") && personas.includes("owner")) return "Entries, barn work, and the next stakes deadline for your horses.";
  if (personas[0] === "trainer") return "Today's entries, workouts, and the horses in your barn.";
  if (personas[0] === "owner") return "Your horses, upcoming entries, and the next nomination deadline.";
  if (personas[0] === "breeder") return "Stakes to nominate, stallion activity, and how the bloodlines are racing.";
  if (personas[0] === "bloodstock") return "Claim Game standouts, sale horses, and the next stakes on the board.";
  if (personas[0] === "admin") return "Race cards, barn activity, and the tools members use today.";
  if (personas[0] === "new") return "Start with today's race cards, then add a horse when you are ready.";
  if (user?.profile?.racingRole === "racing_fan") return "Watch today's races, follow Racing Challenge, and use paper-ticket coaching when it is on.";
  return "Today's race cards, horses you follow, and the next race worth a look.";
}

const ORDER: Record<DashPersona, DashSectionId[]> = {
  owner: ["your-horses", "nominations", "racing-desk", "stakes", "claim-game", "ai-tools", "workouts", "breeding", "leaderboard", "in-form", "my-racing", "racing-notes"],
  trainer: ["your-horses", "racing-desk", "workouts", "claim-game", "nominations", "ai-tools", "stakes", "breeding", "leaderboard", "in-form", "my-racing", "racing-notes"],
  breeder: ["nominations", "breeding", "your-horses", "racing-desk", "stakes", "ai-tools", "claim-game", "workouts", "leaderboard", "in-form", "my-racing", "racing-notes"],
  bloodstock: ["claim-game", "racing-desk", "nominations", "stakes", "ai-tools", "your-horses", "breeding", "workouts", "leaderboard", "in-form", "my-racing", "racing-notes"],
  fan: ["racing-desk", "your-horses", "claim-game", "ai-tools", "stakes", "leaderboard", "in-form", "nominations", "workouts", "breeding", "my-racing", "racing-notes"],
  admin: ["racing-desk", "your-horses", "claim-game", "nominations", "workouts", "ai-tools", "stakes", "breeding", "leaderboard", "in-form", "my-racing", "racing-notes"],
  new: ["racing-desk", "your-horses", "ai-tools", "claim-game", "stakes", "nominations", "workouts", "breeding", "leaderboard", "in-form", "my-racing", "racing-notes"],
};

export function sectionOrder(user: User | null): DashSectionId[] {
  const personas = personasFor(user);
  const seen = new Set<DashSectionId>();
  const order: DashSectionId[] = [];
  for (const persona of personas) {
    for (const id of ORDER[persona]) {
      if (seen.has(id)) continue;
      seen.add(id);
      order.push(id);
    }
  }
  return order;
}

export const SECTION_JUMP: Record<DashSectionId, string> = {
  "your-horses": "Your horses",
  "racing-desk": "Entries & results",
  nominations: "Stakes deadlines",
  "claim-game": "Claim Game",
  workouts: "Workouts",
  breeding: "Breeding",
  "ai-tools": "Stayblz AI",
  stakes: "Stakes",
  leaderboard: "Leaders",
  "in-form": "In form",
  "my-racing": "My account",
  "racing-notes": "Racing news",
};
