import { ApiError } from "../api";

export function isSchemaPending(error: unknown) {
  return error instanceof ApiError && error.status === 503 && (error.code === "schema_pending" || error.details.code === "schema_pending");
}

export function isFeatureOff(error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.code === "route_not_found");
}

export function reproError(error: unknown, fallback = "Reproduction records couldn't be loaded just now.") {
  if (isSchemaPending(error)) {
    return "Reproduction tables are not on this database yet. Barn staff need to run the Apply reproduction migration workflow in stayblz-backend.";
  }
  if (error instanceof ApiError) return error.message || fallback;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
