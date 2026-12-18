import { api } from "../../api";
import type { User } from "../../types";

/**
 * Device sign-in uses a WebAuthn passkey (Face ID, Touch ID, fingerprint, or Windows Hello).
 * This file never opens the camera and never reads or uploads a face image.
 */

export type SavedPasskey = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
};

const PASSKEY_ID = /^[\w-]{1,128}$/;
const CHALLENGE_ID = /^[\w.-]{8,200}$/;

export function deviceSignInLabel(): string {
  if (typeof navigator === "undefined") return "Sign in with this device";
  const ua = navigator.userAgent || "";
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return "Sign in with Face ID";
  if (/Macintosh|Mac OS X/.test(ua)) return "Sign in with Touch ID";
  if (/Android/.test(ua)) return "Sign in with face or fingerprint";
  if (/Windows/.test(ua)) return "Sign in with Windows Hello";
  return "Sign in with this device";
}

/** A short name stored with the passkey. It is the device kind, not a biometric. */
export function deviceName(): string {
  if (typeof navigator === "undefined") return "This device";
  const ua = navigator.userAgent || "";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  return "This device";
}

/** True only when this browser can ask the device itself to confirm the person. */
export async function platformPasskeyReady(): Promise<boolean> {
  if (typeof window === "undefined" || typeof window.PublicKeyCredential === "undefined") return false;
  if (!navigator.credentials?.get || !navigator.credentials.create) return false;
  try {
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    return false;
  }
  return false;
}

export function bufferFromBase64url(value: string): ArrayBuffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > 8192) throw new Error("bad encoding");
  const pad = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = pad + "=".repeat((4 - (pad.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function base64urlFromBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function transports(value: unknown): AuthenticatorTransport[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const allowed = new Set(["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"]);
  const list = value.filter((item): item is AuthenticatorTransport => typeof item === "string" && allowed.has(item));
  return list.length ? list : undefined;
}

function descriptors(value: unknown): PublicKeyCredentialDescriptor[] {
  if (!Array.isArray(value)) return [];
  const out: PublicKeyCredentialDescriptor[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as { id?: unknown; type?: unknown; transports?: unknown };
    if (row.type !== "public-key" || typeof row.id !== "string") continue;
    try {
      out.push({ type: "public-key", id: bufferFromBase64url(row.id), transports: transports(row.transports) });
    } catch {
      /* Skip an id this page can't read. */
    }
  }
  return out;
}

function readChallenge(body: unknown, fallback: string): { challengeId: string; options: Record<string, unknown> } {
  if (!body || typeof body !== "object") throw new Error(fallback);
  const raw = body as { challengeId?: unknown; options?: unknown };
  if (typeof raw.challengeId !== "string" || !CHALLENGE_ID.test(raw.challengeId)) throw new Error(fallback);
  if (!raw.options || typeof raw.options !== "object") throw new Error(fallback);
  return { challengeId: raw.challengeId, options: raw.options as Record<string, unknown> };
}

function credentialJSON(credential: PublicKeyCredential) {
  const response = credential.response;
  const base = {
    id: credential.id,
    rawId: base64urlFromBuffer(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    ...(credential.authenticatorAttachment ? { authenticatorAttachment: credential.authenticatorAttachment } : {}),
  };
  if ("attestationObject" in response && response.attestationObject) {
    const created = response as AuthenticatorAttestationResponse;
    const carried = typeof created.getTransports === "function" ? created.getTransports() : undefined;
    return {
      ...base,
      response: {
        clientDataJSON: base64urlFromBuffer(created.clientDataJSON),
        attestationObject: base64urlFromBuffer(created.attestationObject),
        ...(carried?.length ? { transports: carried } : {}),
      },
    };
  }
  const assertion = response as AuthenticatorAssertionResponse;
  return {
    ...base,
    response: {
      clientDataJSON: base64urlFromBuffer(assertion.clientDataJSON),
      authenticatorData: base64urlFromBuffer(assertion.authenticatorData),
      signature: base64urlFromBuffer(assertion.signature),
      ...(assertion.userHandle ? { userHandle: base64urlFromBuffer(assertion.userHandle) } : {}),
    },
  };
}

export function readPasskey(value: unknown): SavedPasskey | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !PASSKEY_ID.test(row.id)) return null;
  const label = typeof row.label === "string" && row.label.trim() ? row.label.trim().slice(0, 80) : "This device";
  return {
    id: row.id,
    label,
    createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
    lastUsedAt: typeof row.lastUsedAt === "string" ? row.lastUsedAt : null,
  };
}

export function readPasskeyList(body: unknown): SavedPasskey[] {
  const list = body && typeof body === "object" && Array.isArray((body as { passkeys?: unknown }).passkeys)
    ? (body as { passkeys: unknown[] }).passkeys
    : [];
  return list.flatMap((item) => {
    const row = readPasskey(item);
    return row ? [row] : [];
  });
}

const signInFailed = "Device sign-in didn't finish. Try again, or use your email and password.";
const saveFailed = "This device couldn't be saved. Try again.";

export async function signInWithPasskey(remember: boolean): Promise<{ user: User; token?: string }> {
  const started = await api.post<unknown>("/api/auth/passkeys/options", { remember });
  const { challengeId, options } = readChallenge(started, "Stayblz couldn't start device sign-in.");
  const challenge = typeof options.challenge === "string" ? options.challenge : "";
  let challengeBytes: ArrayBuffer;
  try {
    challengeBytes = bufferFromBase64url(challenge);
  } catch {
    throw new Error("Stayblz couldn't start device sign-in.");
  }
  const allow = descriptors(options.allowCredentials);
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: challengeBytes,
      timeout: typeof options.timeout === "number" ? options.timeout : 60_000,
      rpId: typeof options.rpId === "string" ? options.rpId : undefined,
      userVerification: "required",
      ...(allow.length ? { allowCredentials: allow } : {}),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("Device sign-in was cancelled.");
  const answer = await api.post<{ user?: User; token?: string }>("/api/auth/passkeys/verify", {
    challengeId,
    remember,
    credential: credentialJSON(credential),
  });
  if (!answer.user?.id) throw new Error(signInFailed);
  return { user: answer.user, token: answer.token };
}

export async function registerPasskey(label: string): Promise<SavedPasskey> {
  const started = await api.post<unknown>("/api/auth/passkeys/register/options", {});
  const { challengeId, options } = readChallenge(started, saveFailed);
  const user = options.user && typeof options.user === "object" ? (options.user as Record<string, unknown>) : null;
  const rp = options.rp && typeof options.rp === "object" ? (options.rp as Record<string, unknown>) : null;
  if (!user || typeof user.id !== "string" || typeof user.name !== "string" || typeof user.displayName !== "string") {
    throw new Error(saveFailed);
  }
  if (!rp || typeof rp.name !== "string") throw new Error(saveFailed);
  const params = Array.isArray(options.pubKeyCredParams)
    ? options.pubKeyCredParams.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as { type?: unknown; alg?: unknown };
        if (row.type !== "public-key" || typeof row.alg !== "number") return [];
        return [{ type: "public-key" as const, alg: row.alg }];
      })
    : [];
  let challengeBytes: ArrayBuffer;
  let userId: ArrayBuffer;
  try {
    challengeBytes = bufferFromBase64url(typeof options.challenge === "string" ? options.challenge : "");
    userId = bufferFromBase64url(user.id);
  } catch {
    throw new Error(saveFailed);
  }
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: challengeBytes,
      rp: { name: rp.name, id: typeof rp.id === "string" ? rp.id : undefined },
      user: { id: userId, name: user.name, displayName: user.displayName },
      pubKeyCredParams: params.length ? params : [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      timeout: typeof options.timeout === "number" ? options.timeout : 60_000,
      attestation: "none",
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
      excludeCredentials: descriptors(options.excludeCredentials),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("This device wasn't added.");
  const answer = await api.post<unknown>("/api/auth/passkeys/register/verify", {
    challengeId,
    label: label.slice(0, 80),
    credential: credentialJSON(credential),
  });
  const saved = readPasskey(answer && typeof answer === "object" ? (answer as { passkey?: unknown }).passkey : null);
  if (!saved) throw new Error(saveFailed);
  return saved;
}
