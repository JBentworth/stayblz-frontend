type DigitalPayResult = { provider: null; status: "coming_soon" };

/**
 * Provider-agnostic stub. No card number is collected. A fee, when one is
 * shown, comes from the payment record, not from this function.
 */
export function startDigitalPay(): DigitalPayResult {
  return { provider: null, status: "coming_soon" };
}
