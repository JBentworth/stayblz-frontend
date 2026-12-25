import { useEffect, useSyncExternalStore } from "react";
import { api } from "../../../api";

/**
 * Which payment processor the server uses, as the browser may know it (never a secret key). The server says so in
 * the data money pages already load (Billing overview, a pay link, Barn office setup) and at GET /api/pay/processor.
 * Until it has said, the Stayblz test processor is assumed (that's what billing ran on before); the server refuses
 * anything that doesn't match its real processor, so a wrong guess can never move money.
 */
export interface ProcessorConfig {
  provider: string;
  /** Real money. */
  live: boolean;
  label: string;
  /** The processor's publishable key for its card fields (null for the test processor). */
  publishableKey: string | null;
  /** true: the stable types its payout bank into Stayblz. false: the processor's onboarding collects it. */
  payoutBankInStayblz: boolean;
}

export const TEST_PROCESSOR: ProcessorConfig = {
  provider: "test",
  live: false,
  label: "Stayblz test processor",
  publishableKey: null,
  payoutBankInStayblz: true,
};

let current: ProcessorConfig = TEST_PROCESSOR;
let known = false;
/** The server has answered (with page data or /api/pay/processor), or couldn't be asked: no more guessing. */
let settled = false;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();

function valid(value: unknown): value is ProcessorConfig {
  const v = value as ProcessorConfig | null;
  return !!v && typeof v.provider === "string" && /^[a-z][a-z0-9_]{1,30}$/.test(v.provider) && typeof v.live === "boolean" && typeof v.label === "string";
}

/** Called with any response that carries `processor` (the server's word wins). */
export function rememberProcessor(value: unknown) {
  if (!valid(value)) return;
  const wasSettled = settled;
  known = true;
  settled = true;
  const next: ProcessorConfig = {
    provider: value.provider,
    live: value.live,
    label: value.label,
    publishableKey: typeof value.publishableKey === "string" ? value.publishableKey : null,
    payoutBankInStayblz: value.payoutBankInStayblz !== false,
  };
  if (JSON.stringify(next) === JSON.stringify(current)) {
    if (!wasSettled) listeners.forEach((l) => l());
    return;
  }
  current = next;
  listeners.forEach((l) => l());
}

function ask() {
  if (known || asking) return;
  asking = api
    .get<{ processor: unknown }>("/api/pay/processor")
    .then((r) => rememberProcessor(r.processor))
    .catch(() => undefined)
    .finally(() => {
      asking = null;
      if (!settled) {
        settled = true;
        listeners.forEach((l) => l());
      }
    });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The processor in use (asks the server once if no page data has said yet). */
export function useProcessor(): ProcessorConfig {
  const config = useSyncExternalStore(subscribe, () => current);
  useEffect(ask, []);
  return config;
}

/** false until the server has said which processor it uses (so a live site never flashes "test mode"). */
export function useProcessorSettled(): boolean {
  const value = useSyncExternalStore(subscribe, () => settled);
  useEffect(ask, []);
  return value;
}

/** true only after the server itself reported the processor (a failed ask stays unknown). */
export function useProcessorKnown(): boolean {
  const value = useSyncExternalStore(subscribe, () => known);
  useEffect(ask, []);
  return value;
}

/** Bank accounts can be added and charged online. Stripe takes a US bank account through Financial Connections. */
export const takesBanks = (c: ProcessorConfig) => c.provider === "test" || c.provider === "stripe";

/** " (test mode)" after success words while no real money moves. */
export const testTag = (c: ProcessorConfig) => (c.live ? "" : " (test mode)");
