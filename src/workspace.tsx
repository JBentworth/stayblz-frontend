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
import { Link } from "react-router-dom";
import { api, clearApiGetCache } from "./api";
import { useAuth } from "./auth";
export interface Stable {
  id: string;
  name: string;
  role: "owner" | "manager" | "member";
}
export interface Teammate {
  id: string;
  displayName: string;
  role: Stable["role"];
}
interface WorkspaceState {
  stables: Stable[];
  active: Stable | null;
  loading: boolean;
  error: string;
  select: (id: string) => void;
  reload: () => Promise<Stable[]>;
}
const Context = createContext<WorkspaceState | null>(null);

function cacheKey(userId: string) {
  return `stayblz.stables.${userId}`;
}

function readStableCache(userId: string): Stable[] {
  if (!userId) return [];
  try {
    const raw = sessionStorage.getItem(cacheKey(userId));
    const parsed = raw ? (JSON.parse(raw) as Stable[]) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => s && typeof s.id === "string" && typeof s.name === "string" && ["owner", "manager", "member"].includes(s.role)) : [];
  } catch {
    return [];
  }
}

function writeStableCache(userId: string, stables: Stable[]) {
  if (!userId) return;
  try {
    sessionStorage.setItem(cacheKey(userId), JSON.stringify(stables));
  } catch {
    /* The last barn is optional across reloads. */
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [stables, setStables] = useState<Stable[]>(() => readStableCache(user?.id ?? ""));
  const [activeId, setActiveId] = useState(() => {
    const cached = readStableCache(user?.id ?? "");
    let saved = "";
    try {
      saved = localStorage.getItem(`stayblz.stable.${user?.id ?? ""}`) ?? "";
    } catch {
      saved = "";
    }
    return cached.some((s) => s.id === saved) ? saved : (cached[0]?.id ?? "");
  });
  const [loading, setLoading] = useState(() => readStableCache(user?.id ?? "").length === 0);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const stablesRef = useRef<Stable[]>([]);
  stablesRef.current = stables;
  const key = `stayblz.stable.${user?.id ?? ""}`;
  const reload = useCallback(async () => {
    const request = ++generation.current;
    if (!stablesRef.current.length) setLoading(true);
    setError("");
    try {
      const response = await api.get<{ stables: Stable[] }>("/api/workspaces");
      if (
        !Array.isArray(response.stables) ||
        response.stables.some(
          (s) =>
            !s ||
            typeof s.id !== "string" ||
            typeof s.name !== "string" ||
            !["owner", "manager", "member"].includes(s.role),
        )
      )
        throw Error("The stable list could not be loaded.");
      if (request !== generation.current) return [];
      setStables(response.stables);
      writeStableCache(user?.id ?? "", response.stables);
      setActiveId((old) => {
        let saved = "";
        try {
          saved = localStorage.getItem(key) ?? "";
        } catch {
          /* Preference is optional. */
        }
        return response.stables.some((s) => s.id === old)
          ? old
          : response.stables.some((s) => s.id === saved)
            ? saved
            : (response.stables[0]?.id ?? "");
      });
      return response.stables;
    } catch (reason) {
      if (request === generation.current) {
        // Keep the last known stable. Clearing it made the sidebar say there was no stable.
        const cached = stablesRef.current.length ? stablesRef.current : readStableCache(user?.id ?? "");
        if (cached.length) {
          setStables(cached);
          setActiveId((old) => (cached.some((s) => s.id === old) ? old : cached[0]?.id ?? ""));
        }
        setError(
          reason instanceof Error
            ? reason.message
            : "Your stables could not be loaded.",
        );
      }
      return stablesRef.current.length ? stablesRef.current : readStableCache(user?.id ?? "");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [key, user?.id]);
  useEffect(() => {
    void reload();
    return () => {
      ++generation.current;
    };
  }, [reload]);
  const select = useCallback(
    (id: string) => {
      if (!stables.some((s) => s.id === id)) return;
      clearApiGetCache();
      setActiveId(id);
      try {
        localStorage.setItem(key, id);
      } catch {
        /* Selection still works. */
      }
    },
    [stables, key],
  );
  const value = useMemo(
    () => ({
      stables,
      active: stables.find((s) => s.id === activeId) ?? null,
      loading,
      error,
      select,
      reload,
    }),
    [stables, activeId, loading, error, select, reload],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw Error("WorkspaceProvider is required.");
  return context;
}
export function useStableApi() {
  const { active } = useWorkspace();
  return useMemo(() => {
    const headers = { "X-Stayblz-Stable": active?.id ?? "" };
    return {
      get: <T,>(path: string, options?: { signal?: AbortSignal; longPoll?: boolean }) =>
        api.get<T>(path, { ...options, headers }),
      post: <T,>(path: string, body?: unknown) =>
        api.post<T>(path, body, { headers }),
      patch: <T,>(path: string, body: unknown) =>
        api.patch<T>(path, body, { headers }),
    };
  }, [active?.id]);
}
export function StableGate({ children }: { children: ReactNode }) {
  const { active, loading, error, reload } = useWorkspace();
  if (loading) return <div className="loading">Loading your stable…</div>;
  if (error)
    return (
      <section className="panel ws-access">
        <h1>Your stable could not be loaded</h1>
        <p role="alert">{error}</p>
        <button className="ws-button" onClick={() => void reload()}>
          Try again
        </button>
      </section>
    );
  if (!active)
    return (
      <section className="panel ws-access">
        <h1>Start your stable</h1>
        <p>
          Create your own stable or accept a team invitation to use team messages,
          inventory, tracking and the stable feed.
        </p>
        <Link className="ws-button" to="/stables">
          Set up your stable
        </Link>
      </section>
    );
  return <>{children}</>;
}
