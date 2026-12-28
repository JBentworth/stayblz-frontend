import { api } from "../api";
import { createRequestId } from "../requestId";
import { claimApi, isMissingRoute } from "./api";
import { parseTrainerCard, type StayblzTrainerMatch, type TrainerCardPayload } from "./trainerCardRules";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function chatIdFromPath(path: string): string {
  const match = path.match(/\/api\/messages\/people\/([A-Za-z0-9_-]{1,80})\/chat$/);
  return match?.[1] ?? "";
}

export async function startTrainerChat(stayblz: StayblzTrainerMatch, body: string): Promise<string> {
  const path = stayblz.chatStartPath || (stayblz.profileId ? `/api/messages/people/${encodeURIComponent(stayblz.profileId)}/chat` : "");
  const person = chatIdFromPath(path) || stayblz.userId || stayblz.profileId;
  if (!person) throw new Error("This trainer cannot be messaged on Stayblz.");
  const thread = await api.post<{ conversation?: { id?: string } }>(path || `/api/messages/people/${encodeURIComponent(person)}/chat`, {});
  const chatId = text(thread?.conversation?.id);
  if (!chatId) throw new Error("A chat couldn't be started.");
  if (body.trim()) {
    await api.post(`/api/messages/${encodeURIComponent(chatId)}/messages`, {
      body: body.trim(),
      clientId: createRequestId(),
      replyTo: null,
    });
  }
  return chatId;
}

export async function loadTrainerCard(trainer: string, track: string, signal?: AbortSignal): Promise<TrainerCardPayload | null> {
  try {
    return parseTrainerCard(await claimApi.trainerCard(trainer, track, signal));
  } catch (error) {
    if (isMissingRoute(error)) return null;
    throw error;
  }
}
