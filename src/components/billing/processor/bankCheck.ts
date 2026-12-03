import { useCallback } from "react";
import { useConfirm } from "../../ui/Confirm";
import { HOSTED_ACTIONS } from "./hosted";
import { useProcessor } from "./processor";

/** The API's answer when the payer's bank wants a check (HTTP 202). The secret is used once and never stored. */
export interface PaymentAction {
  type: "confirm";
  paymentId: string;
  clientSecret: string;
}

/**
 * Finishes the payer's bank check (3-D Secure), then asks the API how the payment ended (`check`).
 * Real processor: its own browser step (HOSTED_ACTIONS). Test processor: a plain dialog stands in for the bank, and
 * its answer is sent as `testAction` (the server only listens to that while the test processor is in use).
 * `check` may answer 202 again (the bank hasn't decided): the caller says "we're waiting for your bank".
 */
export function useBankCheck() {
  const confirm = useConfirm();
  const config = useProcessor();
  return useCallback(
    async <T,>(action: PaymentAction, check: (testAction?: "approve" | "fail") => Promise<T>): Promise<T> => {
      if (config.provider === "test") {
        const approved = await confirm({
          title: "Your bank wants you to confirm this payment",
          message: "Test mode: a real bank shows its own check here, like a code by text or in its app. Choose what the bank says.",
          confirmLabel: "Approve the payment",
          cancelLabel: "Decline",
        });
        return check(approved ? "approve" : "fail");
      }
      const finish = HOSTED_ACTIONS[config.provider];
      if (finish) {
        try {
          await finish(config, action.clientSecret);
        } catch {
          // Closed or failed: the API's answer below says how the payment stands.
        }
      }
      return check();
    },
    [confirm, config],
  );
}
