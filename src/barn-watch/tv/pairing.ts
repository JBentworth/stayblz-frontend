import type { TvPairingCreated } from "./types";

export type PairingPhase = "boot" | "requesting" | "waiting" | "expired" | "approved" | "unavailable" | "error";

export type PairingState = {
  phase: PairingPhase;
  pairingId: string;
  claimSecret: string;
  displayCode: string;
  expiresAt: string;
  interval: number;
  barnId: string;
  displayName: string;
  sessionExpiresAt: string;
  message: string;
};

export type PairingEvent =
  | { type: "boot" }
  | { type: "request" }
  | { type: "created"; pairing: TvPairingCreated }
  | { type: "pending" }
  | { type: "approved"; barnId: string; displayName: string; expiresAt: string }
  | { type: "gone" }
  | { type: "tick"; now: number }
  | { type: "retry" }
  | { type: "unavailable"; message: string }
  | { type: "fail"; message: string }
  | { type: "session_invalid" }
  | { type: "resume_session"; barnId: string; displayName: string; expiresAt: string };

export const PAIRING_INSTRUCTION =
  "On your phone, open Stayblz, then Barn Watch, then Pair a TV, and enter this code";

export function emptyPairingState(): PairingState {
  return {
    phase: "boot",
    pairingId: "",
    claimSecret: "",
    displayCode: "",
    expiresAt: "",
    interval: 3,
    barnId: "",
    displayName: "",
    sessionExpiresAt: "",
    message: "",
  };
}

export function pairingExpired(expiresAt: string, now = Date.now()): boolean {
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) && at <= now;
}

export function reducePairing(state: PairingState, event: PairingEvent): PairingState {
  switch (event.type) {
    case "boot":
      return { ...emptyPairingState(), phase: "boot" };
    case "request":
      return { ...emptyPairingState(), phase: "requesting" };
    case "created":
      return {
        ...emptyPairingState(),
        phase: pairingExpired(event.pairing.expiresAt) ? "expired" : "waiting",
        pairingId: event.pairing.pairingId,
        claimSecret: event.pairing.claimSecret,
        displayCode: event.pairing.displayCode,
        expiresAt: event.pairing.expiresAt,
        interval: event.pairing.interval,
      };
    case "pending":
      if (state.phase !== "waiting") return state;
      return state;
    case "approved":
      return {
        ...state,
        phase: "approved",
        pairingId: "",
        claimSecret: "",
        displayCode: "",
        barnId: event.barnId,
        displayName: event.displayName,
        sessionExpiresAt: event.expiresAt,
        message: "",
      };
    case "gone":
      return { ...state, phase: "expired", message: "That code expired. Get a new code." };
    case "tick":
      if (state.phase === "waiting" && pairingExpired(state.expiresAt, event.now)) {
        return { ...state, phase: "expired", message: "That code expired. Get a new code." };
      }
      return state;
    case "retry":
      return { ...emptyPairingState(), phase: "requesting" };
    case "unavailable":
      return { ...state, phase: "unavailable", message: event.message };
    case "fail":
      return { ...state, phase: "error", message: event.message };
    case "session_invalid":
      return { ...emptyPairingState(), phase: "requesting", message: "This TV needs to be paired again." };
    case "resume_session":
      return {
        ...emptyPairingState(),
        phase: "approved",
        barnId: event.barnId,
        displayName: event.displayName,
        sessionExpiresAt: event.expiresAt,
      };
    default:
      return state;
  }
}

export function shouldPollClaim(state: PairingState, now = Date.now()): boolean {
  return state.phase === "waiting" && Boolean(state.pairingId && state.claimSecret) && !pairingExpired(state.expiresAt, now);
}
