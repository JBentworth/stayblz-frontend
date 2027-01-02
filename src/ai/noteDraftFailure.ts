import { ApiError, friendly } from "../api";
import { MISSING_WORKFLOW_COPY, isMissingRoute, paymentRequired } from "./contract";

export const DRAFT_FAILED = "Stayblz AI couldn't finish that. Try again.";
export const DRAFT_AI_UNAVAILABLE = "Stayblz AI is temporarily unavailable. You can create the invoice manually.";
const AI_CODES = new Set(["ai_unavailable", "stayblz_ai_unavailable", "ai_not_configured", "model_unconfigured", "model_key_missing"]);
const VAGUE_DRAFT = /couldn['’]t finish that|something went wrong|isn['’]t answering right now|isn['’]t ready yet/i;

function serverText(reason: ApiError): string {
  const message = typeof reason.details.message === "string" ? reason.details.message.trim() : "";
  const error = typeof reason.details.error === "string" ? reason.details.error.trim() : "";
  return message || error;
}

function usableAiMessage(text: string): boolean {
  const value = text.trim();
  if (!value || VAGUE_DRAFT.test(value)) return false;
  if (value === friendly.starting || value === friendly.server || value === friendly.network || value === friendly.timeout) return false;
  return /stayblz|ai\b|unavailable|configured|invoice|temporarily|manually|model key|try again/i.test(value);
}

export function draftFailure(reason: unknown): { pay: boolean; text: string; manual: boolean } {
  if (paymentRequired(reason)) {
    return { pay: true, manual: false, text: "Add a card or bank account before Stayblz AI can draft this. The invoice stays as you left it." };
  }
  if (isMissingRoute(reason)) return { pay: false, manual: false, text: MISSING_WORKFLOW_COPY };
  if (reason instanceof ApiError) {
    const code = String(reason.code ?? reason.details.code ?? "").toLowerCase();
    const text = serverText(reason) || reason.message.trim();
    const unavailable = reason.status === 503 || AI_CODES.has(code);
    if (unavailable) {
      return { pay: false, manual: true, text: usableAiMessage(text) ? text : DRAFT_AI_UNAVAILABLE };
    }
    if (AI_CODES.has(code) && usableAiMessage(text)) return { pay: false, manual: true, text };
    if (reason.status >= 400 && reason.status < 500 && text) return { pay: false, manual: false, text };
    if (reason.status === 502 || reason.status === 504) return { pay: false, manual: true, text: DRAFT_AI_UNAVAILABLE };
    if (reason.status >= 500) return { pay: false, manual: false, text: friendly.server };
    if (reason.message.trim() && !VAGUE_DRAFT.test(reason.message)) return { pay: false, manual: false, text: reason.message };
  }
  if (reason instanceof Error && reason.message.trim() && !VAGUE_DRAFT.test(reason.message)) {
    return { pay: false, manual: false, text: reason.message };
  }
  return { pay: false, manual: false, text: DRAFT_FAILED };
}
