import { useEffect, useState } from "react";
import { inventoryItemsFrom, type BarnHorse } from "./barnInventoryParse";
import { inventoryVisitKey, peekVisit, rememberVisit } from "./visitCache";
import { useStableApi, useWorkspace } from "./workspace";

export type { BarnHorse };
export { inventoryItemsFrom };

export type BarnInventory = {
  items: BarnHorse[] | null;
  error: string;
  loading: boolean;
  reload: () => void;
};

/** One barn roster for `/workspace`. The summary card and Stable updates both read this list. */
export function useBarnInventory(): BarnInventory {
  const { active } = useWorkspace();
  const api = useStableApi();
  const cacheKey = active?.id ? inventoryVisitKey(active.id) : "";
  const [items, setItems] = useState<BarnHorse[] | null>(() => (cacheKey ? peekVisit<BarnHorse[]>(cacheKey) ?? null : null));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !!active && !peekVisit(cacheKey));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!active) {
      setItems(null);
      setError("");
      setLoading(false);
      return;
    }
    const key = inventoryVisitKey(active.id);
    const held = peekVisit<BarnHorse[]>(key) ?? null;
    setItems(held);
    setLoading(!held);
    const controller = new AbortController();
    setError("");
    api
      .get<unknown>("/api/inventory", { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const next = inventoryItemsFrom(body);
        rememberVisit(key, next);
        setItems(next);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (!held) {
          setItems(null);
          setError("The horse list couldn't be read just now.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [active?.id, api, tick]);

  return { items, error, loading, reload: () => setTick((n) => n + 1) };
}
