import { Capacitor, registerPlugin } from "@capacitor/core";
import { api } from "../api";
import { isNativeIosApp } from "./native-app";

type PurchaseResult = { signedTransaction?: string; cancelled?: boolean };
type RestoreResult = { signedTransactions?: string[] };

const StayblzPurchases = registerPlugin<{
  purchase(options: { productId: string }): Promise<PurchaseResult>;
  restore(): Promise<RestoreResult>;
}>("StayblzPurchases");

export const APPLE_PRODUCT_BY_KEY: Record<string, string> = {
  tv_monthly: "com.stayblz.app.tv.monthly",
  tv_yearly: "com.stayblz.app.tv.yearly",
  stayblz_ai_monthly: "com.stayblz.app.ai.monthly",
  hip_ai_month: "com.stayblz.app.hip.month",
  stallion_showcase: "com.stayblz.app.stallion.showcase",
  hip_ai_single: "com.stayblz.app.hip.single",
  hip_ai_pack10: "com.stayblz.app.hip.pack10",
  hip_ai_sale: "com.stayblz.app.hip.sale",
  catalog_page: "com.stayblz.app.catalog.page",
  listing_feature_7: "com.stayblz.app.listing.feature7",
  listing_feature_30: "com.stayblz.app.listing.feature30",
  stallion_feature_7: "com.stayblz.app.stallion.feature7",
  stallion_feature_30: "com.stayblz.app.stallion.feature30",
};

/** Digital purchases in the iOS app go through Apple. The website keeps Stripe. */
export function usesApplePurchases() {
  return isNativeIosApp();
}

export function appleProductId(productKey: string) {
  return APPLE_PRODUCT_BY_KEY[productKey] ?? "";
}

export async function buyAppleProduct(productKey: string, targetId = "") {
  const productId = appleProductId(productKey);
  if (!productId) throw new Error("That App Store product is not set up.");
  if (!Capacitor.isNativePlatform() && !isNativeIosApp()) {
    throw new Error("Apple purchases are only available in the iPhone app.");
  }
  const bought = await StayblzPurchases.purchase({ productId });
  if (bought.cancelled) throw new Error("The purchase was cancelled.");
  if (!bought.signedTransaction) throw new Error("Apple did not return a purchase receipt.");
  return api.post<{ ok: true }>("/api/iap/transactions", { signedTransaction: bought.signedTransaction, targetId });
}

export async function restoreApplePurchases() {
  const restored = await StayblzPurchases.restore();
  const signedTransactions = restored.signedTransactions ?? [];
  if (!signedTransactions.length) throw new Error("No App Store purchases were found for this Apple ID.");
  return api.post<{ ok: true }>("/api/iap/restore", { signedTransactions });
}
