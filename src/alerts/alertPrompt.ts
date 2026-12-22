export type PushPromptReason = "follow" | "first-follow" | "entry" | "signup" | "getting-started" | "enable-push";

export interface PushPromptRequest {
  reason: PushPromptReason;
  horseName?: string;
}

const EVENT = "stayblz:push-prompt";

/** Ask for the contextual push prompt. Callers fire this after a follow, Getting Started, or ?enable=push. */
export function offerPushPrompt(request: PushPromptRequest) {
  window.dispatchEvent(new CustomEvent<PushPromptRequest>(EVENT, { detail: request }));
}

export function onPushPrompt(hear: (request: PushPromptRequest) => void) {
  const listener = (event: Event) => hear((event as CustomEvent<PushPromptRequest>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function promptTitle(request: PushPromptRequest): string {
  if ((request.reason === "follow" || request.reason === "first-follow" || request.reason === "entry") && request.horseName) {
    return `Want an alert when ${request.horseName} runs?`;
  }
  if (request.reason === "signup") return "Turn on Stayblz alerts?";
  if (request.reason === "getting-started") return "Get these alerts on this device?";
  return "Turn on Stayblz alerts";
}

export const PROMPT_BENEFIT = "Know the second your horse is entered, scratched or wins.";
