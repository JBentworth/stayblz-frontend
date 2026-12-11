import { isPPDestination } from "./components/pps/catalog";
import { AVAILABILITY, METHODS, SORTS } from "./components/stallions/options";
import { isKnownBreed } from "./components/stallions/breeds";

const STALLION_UUID = /^[0-9a-f-]{36}$/;

/** Stayblz Stallions paths we may return to after sign-in, including a breed directory and its filters. */
function stallionsDestination(value: string): boolean {
  const hash = value.indexOf("#");
  const bare = hash === -1 ? value : value.slice(0, hash);
  const split = bare.indexOf("?");
  const path = split === -1 ? bare : bare.slice(0, split);
  const query = split === -1 ? "" : bare.slice(split + 1);
  if (
    path !== "/stallions" &&
    path !== "/stallions/quarter-horses" &&
    path !== "/stallions/thoroughbreds" &&
    path !== "/stallions/needs-breed" &&
    path !== "/stallions/other" &&
    !/^\/stallions\/other\/(standardbred|arabian|paint|appaloosa|warmblood|other)$/.test(path) &&
    path !== "/stallions/mares" &&
    path !== "/stallions/manage" &&
    !/^\/stallions\/manage\/(new|[0-9a-f-]{36})$/.test(path) &&
    path !== "/stallions/requests" &&
    path !== "/stallions/mating" &&
    path !== "/stallions/compare" &&
    !/^\/stallions\/[0-9a-f-]{36}$/.test(path)
  )
    return false;
  if (!query) return true;
  if (query.length > 500) return false;
  const params = new URLSearchParams(query);
  for (const [key, raw] of params) {
    if (raw.length > 120) return false;
    if (raw === "") continue;
    if (key === "side" && raw !== "received" && raw !== "sent") return false;
    else if (key === "ask" && raw !== "1") return false;
    else if (key === "stallion" && !STALLION_UUID.test(raw)) return false;
    else if (key === "ids" && (raw.split(",").length > 3 || raw.split(",").some((id) => !STALLION_UUID.test(id)))) return false;
    else if (key === "breed" && !isKnownBreed(raw)) return false;
    else if (key === "group" && raw !== "unset" && !isKnownBreed(raw)) return false;
    else if (key === "sort" && !SORTS.some((s) => s.value === raw)) return false;
    else if ((key === "privateFee" || key === "video" || key === "inData" || key === "saved") && raw !== "1") return false;
    else if ((key === "feeMin" || key === "feeMax") && !/^\d{1,7}$/.test(raw)) return false;
    else if (key === "availability" && !AVAILABILITY.some((a) => a.value === raw)) return false;
    else if (key === "method" && !METHODS.some((m) => m.value === raw)) return false;
    else if (key === "region" && !/^[A-Za-z0-9-]{2,12}$/.test(raw)) return false;
    else if ((key === "q" || key === "sire" || key === "ancestor") && !/^[\p{L}\p{N} .,'-]{1,60}$/u.test(raw)) return false;
    else if (
      key !== "side" &&
      key !== "ask" &&
      key !== "stallion" &&
      key !== "ids" &&
      key !== "breed" &&
      key !== "group" &&
      key !== "sort" &&
      key !== "privateFee" &&
      key !== "video" &&
      key !== "inData" &&
      key !== "saved" &&
      key !== "feeMin" &&
      key !== "feeMax" &&
      key !== "availability" &&
      key !== "method" &&
      key !== "region" &&
      key !== "q" &&
      key !== "sire" &&
      key !== "ancestor"
    )
      return false;
  }
  return true;
}

const destinations = new Set([
  "/dashboard",
  "/account",
  "/entries",
  "/results",
  "/workouts",
  "/speed-figures",
  "/statistics",
  "/stakes",
  "/virtual-stable",
  "/tracker",
  "/stables",
  "/messages",
  "/inventory",
  "/my-racing",
  "/workspace",
  "/workspace/virtual",
  "/team-messages",
  "/paddock",
]);

/** Pages we may send people to after they sign in (never an outside address). */
export const allowedDestination = (value: unknown): value is string =>
  typeof value === "string" &&
  (destinations.has(value) ||
    /^\/updates(\/[a-z0-9-]{1,80})?$/.test(value) ||
    /^\/racing\/(days|races|horses|people)\/[0-9a-f-]{36}$/.test(value) ||
    /^\/paddock\/[a-z]{4}-[a-z]{4}$/.test(value) ||
    stallionsDestination(value) ||
    isPPDestination(value));

/** Where a signed-in visitor goes from the home, log in or sign up address. */
export function signedInDestination(state: unknown): string {
  const wanted = (state as { destination?: unknown } | null)?.destination;
  return allowedDestination(wanted) ? wanted : "/dashboard";
}
