import { useEffect, useState } from "react";
import { api } from "../api";
import { useWorkspace } from "../workspace";
import Switch from "../components/ui/Switch";

/** Share a personal horse into the active barn with one switch. */
export default function ShareBarnToggle({
  horseId,
  horseName,
  linked: linkedProp,
  onLinked,
}: {
  horseId: string;
  horseName: string;
  linked?: boolean;
  onLinked?: (horseId: string) => void;
}) {
  const { active, stables } = useWorkspace();
  const barn = active ?? stables[0] ?? null;
  const [linkedLocal, setLinkedLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linked = linkedProp ?? linkedLocal;

  useEffect(() => {
    if (linkedProp !== undefined || !barn?.id) return;
    const controller = new AbortController();
    api
      .get<unknown>("/api/inventory/my-horses", {
        signal: controller.signal,
        headers: { "X-Stayblz-Stable": barn.id },
        timeoutMs: 8000,
      })
      .then((body) => {
        if (controller.signal.aborted) return;
        const rows = body && typeof body === "object" && Array.isArray((body as { horses?: unknown[] }).horses)
          ? (body as { horses: { ownerHorseId?: string; id?: string; alreadyLinked?: boolean }[] }).horses
          : [];
        const row = rows.find((item) => item.ownerHorseId === horseId || item.id === horseId);
        setLinkedLocal(!!row?.alreadyLinked);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [barn?.id, horseId, linkedProp]);

  if (!barn) return null;

  async function toggle(next: boolean) {
    if (!barn || busy) return;
    if (!next) {
      setError("This horse stays in the barn until a manager unlinks it from barn records.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post("/api/inventory/link-my-horses", { ownerHorseIds: [horseId], ownership: "stable" }, { headers: { "X-Stayblz-Stable": barn.id } });
      setLinkedLocal(true);
      onLinked?.(horseId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That horse couldn't be shared.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cm-share-barn">
      <Switch
        checked={linked}
        disabled={busy || linked}
        onChange={(next) => void toggle(next)}
        label={`Share with ${barn.name}`}
        hint={linked ? "This horse is in the barn." : "Adds this personal horse to the barn roster."}
      />
      {error ? <p className="cm-error" role="alert">{error}</p> : null}
      <span className="sr-only">{horseName}</span>
    </div>
  );
}
