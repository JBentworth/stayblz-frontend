import type { DigitalPayResult } from "./contract";

/**
 * Provider-agnostic stub. No card number is collected. A later provider
 * can replace this function without changing the review step.
 */
export function startDigitalPay(): DigitalPayResult {
  return { provider: null, status: "coming_soon" };
}
