import { onAccountChange } from "../accountMemory";
import type { ClaimStatus } from "./parse";

let held: ClaimStatus | null = null;

export function peekClaimStatusHold(): ClaimStatus | null {
  return held;
}

export function rememberClaimStatusHold(status: ClaimStatus | null) {
  held = status;
}

onAccountChange(() => {
  held = null;
});
