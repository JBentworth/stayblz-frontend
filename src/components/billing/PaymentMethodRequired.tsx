import { lazy, Suspense, useEffect, useState } from "react";
import { ApiError } from "../../api";
import { askPaidFeature, paidFeatureBlock } from "./PaidFeature";

const AddMethodDialog = lazy(() => import("./AddMethodDialog"));

/** The API refused a paid action because no card or US bank account is saved. */
export function paymentMethodRequired(error: unknown) {
  return error instanceof ApiError && error.status === 402 && error.code === "PAYMENT_METHOD_REQUIRED";
}

let pending: ((added: boolean) => void) | null = null;
const listeners = new Set<() => void>();

function waitForMethod(): Promise<boolean> {
  return new Promise((resolve) => {
    pending = resolve;
    listeners.forEach((listener) => listener());
  });
}

/**
 * Runs a paid action. A 402 PAYMENT_METHOD_REQUIRED opens the sheet, then tries once more
 * after a card or bank account is saved.
 */
export async function runPaidAction<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    const blocked = paidFeatureBlock(error);
    if (blocked) {
      const approved = await askPaidFeature(blocked.feature, blocked.hasPaymentMethod);
      if (!approved) throw error;
      return await action();
    }
    if (!paymentMethodRequired(error)) throw error;
    const added = await waitForMethod();
    if (!added) throw error;
    return await action();
  }
}

/** Mount once. Shows the add-card-or-bank sheet when a paid action is blocked. */
export default function PaymentMethodRequired() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listener = () => setOpen(pending !== null);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  if (!open) return null;
  const finish = (added: boolean) => {
    const done = pending;
    pending = null;
    setOpen(false);
    done?.(added);
  };
  return (
    <Suspense fallback={null}>
      <AddMethodDialog first={false} onClose={() => finish(false)} onAdded={() => finish(true)} />
    </Suspense>
  );
}
