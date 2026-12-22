import { api } from "../../api";
import type { HipAiOffer } from "./HipAiPaywall";

export function loadHipAiOffer(hipId: string, saleId: string) {
  return api.get<HipAiOffer>(`/api/ai/hip-analysis/offer?hipId=${encodeURIComponent(hipId)}&saleId=${encodeURIComponent(saleId)}`);
}

export function startHipAiCheckout(kind: "pack" | "month_pass") {
  return api.post<{ clientSecret: string; publishableKey: string; paymentIntentId: string; amountCents: number }>("/api/ai/hip-analysis/checkout", { kind });
}

export function approveHipAiPack() {
  return api.post<{ ok: true }>("/api/ai/hip-analysis/approve", { kind: "pack" });
}

export function confirmHipAiCheckout(stripeRef: string, savedWhere = "wall") {
  return api.post<{ ok: true }>("/api/ai/hip-analysis/checkout/confirm", { stripeRef, savedWhere });
}

export function startHipAiSetup(where: "after_third" | "near_end") {
  return api.post<{ clientSecret: string; publishableKey: string; setupIntentId: string }>("/api/ai/hip-analysis/setup", { where });
}

export function dismissHipAiCardPrompt(where: "after_third" | "near_end") {
  return api.post<{ ok: true }>("/api/ai/hip-analysis/card-prompt", { where });
}

export function noteHipAiSignal(kind: "share" | "save") {
  return api.post<{ ok: true }>("/api/ai/hip-analysis/signal", { kind });
}

export function unlockHipAi(hipId: string, saleId: string) {
  return api.post<{ offer: HipAiOffer }>("/api/ai/hip-analysis/purchase", { hipId, saleId });
}

export function undoHipAi(hipId: string) {
  return api.post<{ balanceCents: number }>("/api/ai/hip-analysis/undo", { hipId });
}
