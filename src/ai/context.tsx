import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { aiApi } from "./api";
import { AI_BILLING, AI_INCLUDED_RUNS, AI_OVERAGE, AI_PRICE, cleanPrefill, hasSuite, isMissingRoute, paymentRequired, type AiStatus, type AiUsage, type ToolId } from "./contract";

export type AiDrawer =
  | { kind: "copilot" }
  | { kind: "tool"; tool: ToolId; prefill: Record<string, string>; onApply?: (result: import("./contract").AiResult) => void }
  | null;

type Phase = "idle" | "loading" | "missing" | "error" | "ready";

type AiContextValue = {
  phase: Phase;
  error: string;
  status: AiStatus | null;
  usage: AiUsage | null;
  usageState: "idle" | "loading" | "ready" | "unreported";
  reload: () => void;
  replaceStatus: (next: AiStatus) => void;
  noteUsage: (next: AiUsage | null) => void;
  openCopilot: () => void;
  openTool: (tool: ToolId, prefill?: Record<string, string>, onApply?: (result: import("./contract").AiResult) => void) => void;
  closeDrawer: () => void;
  drawer: AiDrawer;
  goToBilling: () => void;
};

const AiContext = createContext<AiContextValue | null>(null);

export function useAi(): AiContextValue {
  const value = useContext(AiContext);
  if (!value) throw new Error("Stayblz AI is only available inside the app.");
  return value;
}

export function useAiOptional(): AiContextValue | null {
  return useContext(AiContext);
}

export function AiProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [usageState, setUsageState] = useState<AiContextValue["usageState"]>("idle");
  const [drawer, setDrawer] = useState<AiDrawer>(null);
  const [tick, setTick] = useState(0);
  const drawerOpen = drawer !== null;

  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (pathname !== "/ai" && !drawerOpen) return;
    let gone = false;
    setPhase((current) => (current === "ready" || current === "missing" || current === "error" ? current : "loading"));
    setError("");
    aiApi
      .status()
      .then((next) => {
        if (gone) return;
        if (!next) {
          setStatus(null);
          setPhase("missing");
          return;
        }
        setStatus(next);
        setPhase("ready");
        if (next.usage) {
          setUsage(next.usage);
          setUsageState("ready");
        }
      })
      .catch((reason) => {
        if (gone) return;
        if (paymentRequired(reason)) {
          setStatus({
            available: true,
            configured: null,
            subscribed: false,
            complimentary: false,
            hasConsent: false,
            hasPaymentMethod: false,
            consentText: "",
            consentVersion: "",
            priceLabel: AI_PRICE,
            includedRuns: AI_INCLUDED_RUNS,
            overageLabel: AI_OVERAGE,
            usage: null,
          });
          setPhase("ready");
          return;
        }
        if (isMissingRoute(reason)) {
          setStatus(null);
          setPhase("missing");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Stayblz AI could not be opened.");
        setPhase("error");
      });
    return () => {
      gone = true;
    };
  }, [drawerOpen, pathname, tick]);

  useEffect(() => {
    if (!hasSuite(status) || status?.usage) return;
    let gone = false;
    setUsageState("loading");
    aiApi
      .usage()
      .then((next) => {
        if (gone) return;
        if (next && next !== "missing") {
          setUsage(next);
          setUsageState("ready");
        } else {
          setUsage(null);
          setUsageState("unreported");
        }
      })
      .catch(() => {
        if (!gone) setUsageState("unreported");
      });
    return () => {
      gone = true;
    };
  }, [status]);

  const replaceStatus = useCallback((next: AiStatus) => {
    setStatus(next);
    setPhase("ready");
    setError("");
    if (next.usage) {
      setUsage(next.usage);
      setUsageState("ready");
    }
  }, []);

  const noteUsage = useCallback((next: AiUsage | null) => {
    if (!next) return;
    setUsage(next);
    setUsageState("ready");
  }, []);

  const goToBilling = useCallback(() => {
    setDrawer(null);
    navigate(AI_BILLING);
  }, [navigate]);

  const value = useMemo<AiContextValue>(
    () => ({
      phase,
      error,
      status,
      usage,
      usageState,
      reload,
      replaceStatus,
      noteUsage,
      openCopilot: () => setDrawer({ kind: "copilot" }),
      openTool: (tool, prefill, onApply) => setDrawer({ kind: "tool", tool, prefill: cleanPrefill(prefill), onApply }),
      closeDrawer: () => setDrawer(null),
      drawer,
      goToBilling,
    }),
    [drawer, error, goToBilling, noteUsage, phase, reload, replaceStatus, status, usage, usageState],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}
