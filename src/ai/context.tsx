import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { afterShellBadgeIdle } from "../shellIdle";
import { useNavigate } from "react-router-dom";
import { aiApi } from "./api";
import { AI_BILLING, AI_INCLUDED_RUNS, AI_OVERAGE, AI_PRICE, cleanPrefill, hasSuite, isNotReady, paymentRequired, type AiStatus, type AiUsage, type ToolId } from "./contract";
import type { AiExplainRequest } from "./explain";

export type AiDrawer =
  | { kind: "copilot" }
  | { kind: "tool"; tool: ToolId; prefill: Record<string, string>; onApply?: (result: import("./contract").AiResult) => void }
  | { kind: "explain"; request: AiExplainRequest }
  | null;

type Phase = "idle" | "loading" | "missing" | "error" | "ready";

type AiContextValue = {
  phase: Phase;
  /** True only when the API says Stayblz AI is available or complimentary. Null while that check is in flight. */
  live: boolean | null;
  error: string;
  status: AiStatus | null;
  usage: AiUsage | null;
  usageState: "idle" | "loading" | "ready" | "unreported";
  reload: () => void;
  replaceStatus: (next: AiStatus) => void;
  noteUsage: (next: AiUsage | null, options?: { refresh?: boolean }) => void;
  refreshUsage: () => void;
  openCopilot: () => void;
  openTool: (tool: ToolId, prefill?: Record<string, string>, onApply?: (result: import("./contract").AiResult) => void) => void;
  openExplain: (request: AiExplainRequest) => void;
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
  const [phase, setPhase] = useState<Phase>("idle");
  const [live, setLive] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [usageState, setUsageState] = useState<AiContextValue["usageState"]>("idle");
  const [drawer, setDrawer] = useState<AiDrawer>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let gone = false;
    setPhase((current) => (current === "ready" || current === "missing" || current === "error" ? current : "loading"));
    setError("");
    const startStatus = () => {
    if (gone) return;
    aiApi
      .status()
      .then((next) => {
        if (gone) return;
        setLive(!!next && (next.available || next.complimentary));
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
        if (isNotReady(reason)) {
          setLive(false);
          setStatus(null);
          setPhase("missing");
          return;
        }
        if (paymentRequired(reason)) {
          setLive(true);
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
        setLive(false);
        setError(reason instanceof Error ? reason.message : "Stayblz AI could not be opened.");
        setPhase("error");
      });
    };
    // First open of the panel should not wait on the shell idle timer.
    const stopIdle = drawer ? (startStatus(), () => undefined) : afterShellBadgeIdle(startStatus);
    return () => {
      gone = true;
      stopIdle();
    };
  }, [tick, drawer]);

  useEffect(() => {
    if (!hasSuite(status)) return;
    if (status?.usage && status.usage.features.length) return;
    if (!((status?.usage?.used ?? 0) > 0)) {
      if (status?.usage) {
        setUsage(status.usage);
        setUsageState("ready");
      }
      return;
    }
    let gone = false;
    setUsageState("loading");
    aiApi
      .usage()
      .then((next) => {
        if (gone) return;
        if (next && next !== "missing") {
          setUsage((current) => ({
            used: next.used ?? current?.used ?? status?.usage?.used ?? null,
            included: next.included ?? current?.included ?? status?.usage?.included ?? null,
            remaining: next.remaining ?? current?.remaining ?? status?.usage?.remaining ?? null,
            overage: next.overage ?? current?.overage ?? status?.usage?.overage ?? null,
            cycle: next.cycle || current?.cycle || status?.usage?.cycle || "",
            features: next.features.length ? next.features : current?.features ?? status?.usage?.features ?? [],
          }));
          setUsageState("ready");
        } else if (status?.usage) {
          setUsage(status.usage);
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

  const refreshUsage = useCallback(() => {
    aiApi
      .usage()
      .then((next) => {
        if (next && next !== "missing" && next.used != null) {
          setUsage(next);
          setUsageState("ready");
        }
      })
      .catch(() => {
        /* Keep the last reported count if this refresh fails. */
      });
  }, []);

  const noteUsage = useCallback((next: AiUsage | null, options?: { refresh?: boolean }) => {
    if (next && (next.used != null || next.remaining != null)) {
      setUsage((current) => {
        const included = next.included ?? current?.included ?? null;
        const used = next.used ?? current?.used ?? null;
        const remaining =
          next.remaining ??
          (used != null && included != null ? Math.max(0, included - used) : current?.remaining ?? null);
        return {
          used,
          included,
          remaining,
          overage: next.overage ?? current?.overage ?? null,
          cycle: next.cycle || current?.cycle || "",
          features: next.features.length ? next.features : current?.features ?? [],
        };
      });
      setUsageState("ready");
    }
    if (options?.refresh !== false) refreshUsage();
  }, [refreshUsage]);

  const goToBilling = useCallback(() => {
    setDrawer(null);
    navigate(AI_BILLING);
  }, [navigate]);

  const value = useMemo<AiContextValue>(
    () => ({
      phase,
      live,
      error,
      status,
      usage,
      usageState,
      reload,
      replaceStatus,
      noteUsage,
      refreshUsage,
      openCopilot: () => setDrawer({ kind: "copilot" }),
      openTool: (tool, prefill, onApply) => {
        if (tool === "listing") return;
        setDrawer({ kind: "tool", tool, prefill: cleanPrefill(prefill), onApply });
      },
      openExplain: (request) => setDrawer({ kind: "explain", request }),
      closeDrawer: () => setDrawer(null),
      drawer,
      goToBilling,
    }),
    [drawer, error, goToBilling, live, noteUsage, phase, refreshUsage, reload, replaceStatus, status, usage, usageState],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}
