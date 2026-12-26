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

/** Startup session checks wait long enough for a slow auth answer instead of aborting and retrying. */
const STARTUP_TIMEOUT_MS = 20_000;
const STARTUP_RETRY_WAITS = [400, 800];

type SessionRestore = { user: User; passSeconds?: number };

/** One in-flight startup session check for the whole page, including React StrictMode remounts. */
let sessionRestoreFlight: Promise<SessionRestore> | null = null;

interface AuthState {
  user: User | null;
  loading: boolean;
  /** True while the startup /api/auth/session check is still in flight. */
  restoring: boolean;
  restoreError: string;
  /** True after the person asked to open log in from the reconnect screen. */
  preferLogin: boolean;
  login: (username: string, password: string, remember?: boolean) => Promise<User>;
  /** A passkey (or any in-page sign-in) already set the session cookie. */
  finishSignIn: (user: User, token?: string | null) => void;
  /** Signs out this device, or every device when `everywhere` is true. */
  logout: (everywhere?: boolean) => Promise<void>;
  acceptUser: (user: User | null) => void;
  /** Re-runs the startup session check after a transient restore failure. */
  retryRestore: () => void;
  /** Leave the reconnect screen and open log in, without treating the last hint as signed out. */
  chooseDifferentAccount: () => void;
}
const AuthContext = createContext<AuthState | undefined>(undefined);

function pause(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function isAbort(error: unknown) {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name?: string }).name === "AbortError");
}

/** A restart or dropped socket can be retried. A timeout or abort must not start a second overlapping check. */
function waking(error: unknown) {
  if (!(error instanceof ApiError) || error.code === "timeout") return false;
  return (
    error.status === 0 ||
    error.code === "server_unavailable" ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  );
}

const RESTORE_ERROR =
  "We couldn't reach Stayblz to check your sign-in. Wait a moment and reload, or log in again.";

async function checkSession(): Promise<SessionRestore> {
  // public/boot.js may have asked already, while the app was downloading. Wait for that same request.
  const asked = primedSession<{ user?: User; passSeconds?: number; signedOut?: boolean }>();
  if (asked) {
    const early = await asked;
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
      timeoutMs: STARTUP_TIMEOUT_MS,
    });
  } catch (error) {
    // An API from before this change (404 during a release) or a failed answer: ask the old way below.
    // A timeout or no network (status 0) is not asked twice.
    if (isAbort(error) || !(error instanceof ApiError) || error.status < 400) throw error;
  }
  if (answer?.user) return { user: answer.user, passSeconds: answer.passSeconds };
  if (answer?.user === null) throw new ApiError(401, "Sign in to continue.");
  try {
    return await api.get<{ user: User }>("/api/auth/me", { timeoutMs: STARTUP_TIMEOUT_MS });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    return api.post<{ user: User }>("/api/auth/refresh", {}, { timeoutMs: STARTUP_TIMEOUT_MS });
  }
}

async function restoreSessionOnce(): Promise<SessionRestore> {
  if (!sessionRestoreFlight) {
    sessionRestoreFlight = (async () => {
      // A server that is restarting (a release takes a few seconds) gives no answer, or a proxy error page
      // instead of our JSON. Keep trying for a short while instead of logging people out. A real answer
      // from our API, even an error, is final.
      for (let attempt = 0; ; attempt++) {
        try {
          return await checkSession();
        } catch (error) {
          if (!waking(error) || attempt >= STARTUP_RETRY_WAITS.length) throw error;
          await pause(STARTUP_RETRY_WAITS[attempt]);
        }
      }
    })().finally(() => {
      sessionRestoreFlight = null;
    });
  }
  return sessionRestoreFlight;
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
  const [preferLogin, setPreferLogin] = useState(false);
  const epoch = useRef(0);
  const optimistic = useRef(!!cached);
  const applyRestore = useCallback(
    (start: number, cancelled: () => boolean) => {
      void restoreSessionOnce()
        .then((response) => {
          if (cancelled() || epoch.current !== start) return;
          rememberSession(true);
          // Only a time the server gave (the /me fallback doesn't say): unknown = the keeper checks soon.
          if (typeof response.passSeconds === "number") markPass(response.passSeconds);
          setUser(response.user);
          optimistic.current = false;
          setRestoreError("");
          setPreferLogin(false);
        })
        .catch((error: unknown) => {
          if (cancelled() || epoch.current !== start) return;
          const signedOut = error instanceof ApiError && error.status === 401;
          // Only a real "not signed in" answer is remembered; a server we couldn't reach says nothing.
          if (signedOut) {
            rememberSession(false);
            setUser(null);
            optimistic.current = false;
            setRestoreError("");
            setPreferLogin(false);
          } else if (!optimistic.current) {
            setRestoreError(RESTORE_ERROR);
          }
        })
        .finally(() => {
          if (cancelled() || epoch.current !== start) return;
          setLoading(false);
          setRestoring(false);
        });
    },
    [setUser],
  );
  useEffect(() => {
    let cancelled = false;
    applyRestore(epoch.current, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [applyRestore]);
  const retryRestore = useCallback(() => {
    setRestoring(true);
    applyRestore(epoch.current, () => false);
  }, [applyRestore]);
  const chooseDifferentAccount = useCallback(() => {
    setPreferLogin(true);
  }, []);
  const finishSignIn = useCallback((next: User, token?: string | null) => {
    ++epoch.current;
    setToken(token ?? null);
    rememberSession(true);
    markPass();
    setUser(next);
    setRestoreError("");
    setPreferLogin(false);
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
    setPreferLogin(false);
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
      preferLogin,
      retryRestore,
      chooseDifferentAccount,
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
        setPreferLogin(false);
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
        setRestoreError("");
        setPreferLogin(false);
      },
      acceptUser,
    }),
    [user, loading, restoring, restoreError, preferLogin, retryRestore, chooseDifferentAccount, acceptUser, finishSignIn],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be inside AuthProvider");
  return context;
}
