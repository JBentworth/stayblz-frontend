import { api } from "../../api";
import type { HipAiOffer } from "./HipAiPaywall";

export function loadHipAiOffer(hipId: string, saleId: string) {
  return api.get<HipAiOffer>(`/api/ai/hip-analysis/offer?hipId=${encodeURIComponent(hipId)}&saleId=${encodeURIComponent(saleId)}`);
}

export function buyHipAiPack() {
  return api.post<{ balanceCents: number }>("/api/ai/hip-analysis/pack", {});
}

export function buyHipAiSalePass(saleId: string) {
  return api.post<{ saleId: string }>("/api/ai/hip-analysis/sale-pass", { saleId });
}

export function unlockHipAi(hipId: string, saleId: string) {
  return api.post<{ offer: HipAiOffer }>("/api/ai/hip-analysis/purchase", { hipId, saleId });
}

export function undoHipAi(hipId: string) {
  return api.post<{ balanceCents: number }>("/api/ai/hip-analysis/undo", { hipId });
}
