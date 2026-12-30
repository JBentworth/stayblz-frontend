import { Capacitor, registerPlugin } from "@capacitor/core";
import { api } from "../api";
import type { User } from "../types";
import { isNativeIosApp } from "./native-app";

const StayblzAppleSignIn = registerPlugin<{
  signIn(): Promise<{ identityToken?: string; email?: string; givenName?: string; familyName?: string; cancelled?: boolean }>;
}>("StayblzAppleSignIn");

export async function signInWithApple(extra: Record<string, unknown> = {}) {
  let identityToken = "";
  let email = "";
  let firstName = typeof extra.firstName === "string" ? extra.firstName : "";
  let lastName = typeof extra.lastName === "string" ? extra.lastName : "";

  if (isNativeIosApp() || Capacitor.getPlatform() === "ios") {
    const result = await StayblzAppleSignIn.signIn();
    if (result.cancelled) throw new Error("Sign in with Apple was cancelled.");
    identityToken = result.identityToken ?? "";
    email = result.email ?? "";
    firstName = firstName || result.givenName || "";
    lastName = lastName || result.familyName || "";
  } else {
    const apple = await loadAppleJs();
    const config = await api.get<{ clientId?: string }>("/api/auth/apple/config");
    if (!config.clientId) throw new Error("Sign in with Apple is not set up yet.");
    apple.auth.init({
      clientId: config.clientId,
      scope: "name email",
      redirectURI: `${window.location.origin}/login`,
      usePopup: true,
    });
    const response = await apple.auth.signIn();
    identityToken = response.authorization?.id_token ?? "";
    email = response.user?.email ?? "";
    firstName = firstName || response.user?.name?.firstName || "";
    lastName = lastName || response.user?.name?.lastName || "";
  }

  if (!identityToken) throw new Error("Apple did not return a sign-in token.");
  return api.post<{ user: User; created?: boolean }>("/api/auth/apple", {
    idToken: identityToken,
    email,
    firstName,
    lastName,
    ...extra,
  });
}

type AppleJs = {
  auth: {
    init(options: Record<string, unknown>): void;
    signIn(): Promise<{
      authorization?: { id_token?: string };
      user?: { email?: string; name?: { firstName?: string; lastName?: string } };
    }>;
  };
};

function loadAppleJs(): Promise<AppleJs> {
  const existing = (window as unknown as { AppleID?: AppleJs }).AppleID;
  if (existing?.auth) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
    script.async = true;
    script.onload = () => {
      const apple = (window as unknown as { AppleID?: AppleJs }).AppleID;
      if (apple?.auth) resolve(apple);
      else reject(new Error("Sign in with Apple couldn't be loaded."));
    };
    script.onerror = () => reject(new Error("Sign in with Apple couldn't be loaded."));
    document.head.appendChild(script);
  });
}
