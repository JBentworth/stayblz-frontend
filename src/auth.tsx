import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError, setToken } from "./api";
import type { User } from "./types";
import { clearAccountDrafts } from "./components/ui/useDraft";
import { endActiveCall } from "./components/paddock/engine/store";
import { runLogoutHooks } from "./logoutHooks";
import { claimAccountMemory, clearAccountMemory } from "./accountMemory";
import {
  cachedUserSnapshot,
  primedSession,
  rememberSession,
  rememberUserSnapshot,
  sessionHint,
  usedPrimedSession,
} from "./sessionHint";
import { markPass } from "./passClock";
import { startSessionKeeper, stopSessionKeeper } from "./sessionKeeper";

/** Startup session checks give up quickly so a stalled phone socket cannot pin the splash. */
const STARTUP_TIMEOUT_MS = 5_000;
/** Even a cached older boot.js with no abort must not leave auth waiting forever. */
const PRIMED_WAIT_MS = 4_500;
const STARTUP_RETRY_WAITS = [400, 800, 1600];

interface AuthState {
  user: User | null;
  loading: boolean;
  /** True while the startup /api/auth/session check is still in flight. */
  restoring: boolean;
  restoreError: string;
  login: (username: string, password: string, remember?: boolean) => Promise<User>;
  /** A passkey (or any in-page sign-in) already set the session cookie. */
  finishSignIn: (user: User, token?: string | null) => void;
  /** Signs out this device, or every device when `everywhere` is true. */
  logout: (everywhere?: boolean) => Promise<void>;
  acceptUser: (user: User | null) => void;
}
const AuthContext = createContext<AuthState | undefined>(undefined);

function waitForPrimed<T>(asked: Promise<T | null>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, ms);
    asked.then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const cached = cachedUserSnapshot();
  const [user, showUser] = useState<User | null>(() => {
    if (cached) claimAccountMemory(cached.id);
    return cached;
  });
  // Before another account's pages draw, what the last account left on this device is dropped.
  const setUser = useCallback((next: User | null) => {
    if (next) {
      claimAccountMemory(next.id);
      rememberUserSnapshot(next);
    } else {
      rememberUserSnapshot(null);
    }
    showUser(next);
  }, []);
  // Signed out last time: log in page at once. Signed in with a cached snapshot: app shell at once.
  // Either way /api/auth/session still revalidates in the background.
  const [loading, setLoading] = useState(() => sessionHint() !== "out" && !cached);
  const [restoring, setRestoring] = useState(() => sessionHint() !== "out");
  const [restoreError, setRestoreError] = useState("");
  const epoch = useRef(0);
  const optimistic = useRef(!!cached);
  useEffect(() => {
    const controller = new AbortController();
    const start = epoch.current;
    // A server that is restarting (a release takes a few seconds) gives no answer, or a proxy error page
    // instead of our JSON. Keep trying for a short while instead of logging people out. A real answer
    // from our API, even an error, is final.
    const waking = (error: unknown) =>
      error instanceof ApiError &&
      (error.status === 0 || error.code === "server_unavailable");
    const pause = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, ms);
        controller.signal.addEventListener("abort", () => {
          window.clearTimeout(timer);
          resolve();
        });
      });
    // public/boot.js may have asked already, while the app was downloading.
    async function check(): Promise<{ user: User; passSeconds?: number }> {
      const asked = primedSession<{ user?: User; passSeconds?: number; signedOut?: boolean }>();
      if (asked) {
        const early = await waitForPrimed(asked, PRIMED_WAIT_MS);
        usedPrimedSession();
        if (early?.user) return { user: early.user, passSeconds: early.passSeconds };
        // It already asked (and renewed if it could), and the server said "signed out": that answer is final.
        if (early?.signedOut) throw new ApiError(401, "Sign in to continue.");
      }
      // One question that renews an ended pass itself and answers {user: null} when signed out: no 401 in the
      // console on every visit (QA report, 2026-12-10).
      let answer: { user?: User | null; passSeconds?: number } | undefined;
      try {
        answer = await api.post<{ user?: User | null; passSeconds?: number }>("/api/auth/session", {}, {
          signal: controller.signal,
          timeoutMs: STARTUP_TIMEOUT_MS,
        });
      } catch (error) {
        // An API from before this change (404 during a release) or a failed answer: ask the old way below.
        // A timeout or no network (status 0) is not asked twice.
        if (controller.signal.aborted || !(error instanceof ApiError) || error.status < 400) throw error;
      }
      if (answer?.user) return { user: answer.user, passSeconds: answer.passSeconds };
      if (answer?.user === null) throw new ApiError(401, "Sign in to continue.");
      try {
        return await api.get<{ user: User }>("/api/auth/me", {
          signal: controller.signal,
          timeoutMs: STARTUP_TIMEOUT_MS,
        });
      } catch (error) {
        if (controller.signal.aborted) throw error;
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        return api.post<{ user: User }>("/api/auth/refresh", {}, {
          signal: controller.signal,
          timeoutMs: STARTUP_TIMEOUT_MS,
        });
      }
    }
    async function restore() {
      try {
        let response: { user: User; passSeconds?: number } | undefined;
        for (let attempt = 0; ; attempt++) {
          try {
            response = await check();
            break;
          } catch (error) {
            if (controller.signal.aborted) return;
            if (!waking(error) || attempt >= STARTUP_RETRY_WAITS.length) throw error;
            await pause(STARTUP_RETRY_WAITS[attempt]);
            if (controller.signal.aborted) return;
          }
        }
        if (!controller.signal.aborted && epoch.current === start) {
          rememberSession(true);
          // Only a time the server gave (the /me fallback doesn't say): unknown = the keeper checks soon.
          if (typeof response.passSeconds === "number") markPass(response.passSeconds);
          setUser(response.user);
          optimistic.current = false;
        }
      } catch (error) {
        const signedOut = error instanceof ApiError && error.status === 401;
        // Only a real "not signed in" answer is remembered; a server we couldn't reach says nothing.
        if (signedOut && !controller.signal.aborted && epoch.current === start) {
          rememberSession(false);
          setUser(null);
          optimistic.current = false;
        }
        if (
          !controller.signal.aborted &&
          epoch.current === start &&
          !signedOut &&
          !optimistic.current
        )
          setRestoreError(
            "We couldn't reach Stayblz to check your sign-in. Wait a moment and reload, or log in again.",
          );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRestoring(false);
        }
      }
    }
    void restore();
    return () => controller.abort();
  }, [setUser]);
  const finishSignIn = useCallback((next: User, token?: string | null) => {
    ++epoch.current;
    setToken(token ?? null);
    rememberSession(true);
    markPass();
    setUser(next);
    setRestoreError("");
    setLoading(false);
    setRestoring(false);
  }, [setUser]);
  const acceptUser = useCallback((next: User | null) => {
    ++epoch.current;
    setToken(null);
    rememberSession(!!next);
    // No markPass() here: saving a profile or "View as" returns the user but doesn't renew the pass.
    setUser(next);
    setRestoreError("");
  }, [setUser]);
  // Signed in: renew the pass before it runs out. Signed out: stop.
  const signedInId = user?.id ?? "";
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (signedInId) startSessionKeeper();
    // Forget the shared clock only on a real sign-out, not while this tab is still starting up.
    else stopSessionKeeper(wasSignedIn.current);
    wasSignedIn.current = !!signedInId;
  }, [signedInId]);
  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      restoring,
      restoreError,
      finishSignIn,
      login: async (username, password, remember = true) => {
        const start = ++epoch.current;
        const response = await api.post<{ user: User; token?: string }>(
          "/api/auth/login",
          { username, password, remember },
        );
        if (epoch.current !== start)
          throw new Error("The sign-in request was cancelled.");
        setToken(response.token ?? null);
        rememberSession(true);
        markPass();
        setUser(response.user);
        setRestoreError("");
        setRestoring(false);
        return response.user;
      },
      logout: async (everywhere = false) => {
        ++epoch.current;
        // While still signed in: e.g. this device stops getting this account's push alerts.
        await runLogoutHooks();
        await api.post("/api/auth/logout", everywhere ? { everywhere: true } : {});
        // A video call belongs to this account: leave it, so sound doesn't carry on after signing out.
        await endActiveCall();
        // Unsent drafts belong to this account; don't leave them for the next person on this device.
        clearAccountDrafts(user?.id);
        clearAccountMemory();
        setToken(null);
        rememberSession(false);
        setUser(null);
      },
      acceptUser,
    }),
    [user, loading, restoring, restoreError, acceptUser, finishSignIn],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be inside AuthProvider");
  return context;
}
