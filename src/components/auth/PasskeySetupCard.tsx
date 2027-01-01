import { useState } from "react";
import { ApiError } from "../../api";
import AuthLayout from "./AuthLayout";
import {
  faceIdReadyMessage,
  faceIdSetupTitle,
  faceIdTurnOnLabel,
  passkeySetupFixMessage,
  rememberPasskeyDismissed,
  rememberThisDevicePasskey,
} from "./passkeyPrompt";
import { deviceName, registerPasskey } from "./webauthn";

type Props = {
  onDone: () => void;
};

/** One-tap Face ID / passkey setup shown right after email or Google sign-in. */
export default function PasskeySetupCard({ onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await registerPasskey(deviceName());
      rememberThisDevicePasskey(saved.id);
      setDone(faceIdReadyMessage());
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 404 || reason.code === "passkeys_unconfigured" || reason.code === "route_not_found")) {
        setError("Face ID sign-in isn't available on Stayblz yet. You can keep using email.");
        return;
      }
      if (reason instanceof DOMException && reason.name === "InvalidStateError") {
        setDone(faceIdReadyMessage());
        return;
      }
      setError(passkeySetupFixMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    rememberPasskeyDismissed();
    onDone();
  }

  return (
    <AuthLayout>
      <section className="au-card gx-glass" aria-labelledby="pk-setup-title">
        <div className="au-body">
          <header className="au-head">
            <h1 id="pk-setup-title">{done ? "You're signed in" : faceIdSetupTitle()}</h1>
            <p>
              {done
                ? done
                : "Stayblz can ask this device to confirm it's you. No photo of your face is taken or stored."}
            </p>
          </header>
          {error && (
            <p className="au-msg is-error" role="alert">
              {error}
            </p>
          )}
          {done ? (
            <button className="au-submit" type="button" onClick={onDone}>
              Continue
            </button>
          ) : (
            <div className="au-alt">
              <button className="au-submit" type="button" onClick={() => void turnOn()} disabled={busy}>
                {busy ? "Waiting for this device…" : faceIdTurnOnLabel()}
              </button>
              <button className="au-passkey" type="button" onClick={skip} disabled={busy}>
                Not now
              </button>
            </div>
          )}
        </div>
      </section>
    </AuthLayout>
  );
}
