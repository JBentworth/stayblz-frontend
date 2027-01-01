import { api } from "../../api";
import { loadAuthProviders } from "./providers";
import {
  PASSKEY_DEVICE_KEY,
  promptDismissed,
  readStored,
  shouldOfferPasskeySetup,
  passkeyJustUsed,
} from "./passkeyPrompt";
import { platformPasskeyReady, readPasskeyList } from "./webauthn";

/** Live check used after sign-in. A failed list request skips the card so the person still gets in. */
export async function loadPasskeySetupOffer(): Promise<boolean> {
  const justUsedPasskey = passkeyJustUsed();
  try {
    const [providers, platformReady] = await Promise.all([loadAuthProviders(), platformPasskeyReady()]);
    if (!providers.passkeys || !platformReady || promptDismissed() || justUsedPasskey) return false;
    const body = await api.get<unknown>("/api/auth/passkeys");
    return shouldOfferPasskeySetup({
      passkeysOn: true,
      platformReady: true,
      dismissed: false,
      justUsedPasskey: false,
      passkeys: readPasskeyList(body),
      deviceId: readStored(PASSKEY_DEVICE_KEY),
    });
  } catch {
    return false;
  }
}
