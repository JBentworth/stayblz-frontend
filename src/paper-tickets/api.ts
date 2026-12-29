import { api, ApiError } from "../api";
import {
  parseAck,
  parseAnalyze,
  parseCoach,
  parseRace,
  parseStats,
  parseStatus,
  parseTicket,
  parseTickets,
  type AnalyzeResult,
  type BetType,
  type CoachResult,
  type PaperStats,
  type PaperStatus,
  type PaperTicket,
  type RaceSnapshot,
} from "./parse";

export type RaceQuery = {
  date: string;
  track: string;
  race: number;
  raceCode: string;
  country: string;
  timezone: string;
};

export type AnalyzeBody = RaceQuery & {
  betType: BetType;
  selections: string[];
  toteOdds?: Record<string, string> | null;
  placeOdds?: string | null;
  comboOdds?: string | null;
};

export type TicketBody = {
  betType: BetType;
  stakeCents: number;
  date: string;
  track: string;
  race: number;
  raceCode?: string;
  country?: string;
  selections: string[];
  odds?: string | null;
  suggestionId?: string | null;
  legs?: { track: string; date: string; raceNumber: number; program: string; odds?: string | null }[];
};

function raceSearch(query: RaceQuery) {
  const params = new URLSearchParams({
    date: query.date,
    track: query.track,
    race: String(query.race),
    raceCode: query.raceCode,
    country: query.country,
    timezone: query.timezone,
  });
  return params.toString();
}

export function paperTicketError(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof ApiError) {
    return { status: error.status, code: error.code ?? "", message: error.message };
  }
  return { status: 0, code: "", message: error instanceof Error ? error.message : "Paper-ticket coaching could not be loaded." };
}

export function isSchemaPending(error: unknown): boolean {
  const info = paperTicketError(error);
  return info.code === "schema_pending" || (error instanceof ApiError && error.details.code === "schema_pending");
}

export function isAckRequired(error: unknown): boolean {
  return paperTicketError(error).code === "ack_required";
}

export function isHiddenRoute(error: unknown): boolean {
  const info = paperTicketError(error);
  return info.status === 404 || info.code === "route_not_found";
}

export const paperTicketsApi = {
  status: (signal?: AbortSignal) => api.get<unknown>("/api/paper-tickets/status", { signal }).then(parseStatus),
  ack: (signal?: AbortSignal) => api.get<unknown>("/api/paper-tickets/ack", { signal }).then(parseAck),
  saveAck: (ackVersion: string) => api.post<unknown>("/api/paper-tickets/ack", { ackVersion }),
  race: (query: RaceQuery, signal?: AbortSignal): Promise<RaceSnapshot> =>
    api.get<unknown>(`/api/paper-tickets/race?${raceSearch(query)}`, { signal }).then(parseRace),
  analyze: (body: AnalyzeBody, signal?: AbortSignal): Promise<AnalyzeResult> =>
    api.post<unknown>("/api/paper-tickets/analyze", body, { signal }).then(parseAnalyze),
  coach: (body: AnalyzeBody, signal?: AbortSignal): Promise<CoachResult> =>
    api.post<unknown>("/api/paper-tickets/coach", body, { signal, timeoutMs: 40_000 }).then(parseCoach),
  list: (signal?: AbortSignal): Promise<PaperTicket[]> => api.get<unknown>("/api/paper-tickets", { signal }).then(parseTickets),
  create: (body: TicketBody) =>
    api.post<{ ticket?: unknown }>("/api/paper-tickets", body).then((answer) => parseTicket(answer.ticket) ?? parseTicket(answer)),
  grade: () => api.post<{ graded?: number }>("/api/paper-tickets/grade", {}),
  stats: (signal?: AbortSignal): Promise<PaperStats> => api.get<unknown>("/api/paper-tickets/stats", { signal }).then(parseStats),
};

export type { PaperStatus };
