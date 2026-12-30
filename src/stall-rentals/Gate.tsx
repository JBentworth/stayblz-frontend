import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";

function stallRentalsFromServer(body: unknown) {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const source = raw.features && typeof raw.features === "object" ? (raw.features as Record<string, unknown>) : raw;
  return source.stallRentals === true || source.stallRentals === "on";
}

/** Stall rentals stay hidden, as not found, unless GET /api/features sends stallRentals on. */
export function StallRentalsOn({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading" | "on" | "off">("loading");
  useEffect(() => {
    let live = true;
    api
      .get<unknown>("/api/features", { background: true, cache: "reload" })
      .then((body) => {
        if (live) setState(stallRentalsFromServer(body) ? "on" : "off");
      })
      .catch(() => {
        if (live) setState("off");
      });
    return () => {
      live = false;
    };
  }, []);
  if (state === "loading") return <PageLoading />;
  if (state !== "on") return <StatusPage kind="not-found" />;
  return children;
}
