import { useEffect, useState } from "react";
import { api } from "../api";
import { useWorkspace } from "../workspace";

/** Share a personal horse into the active barn with one toggle. */
export default function ShareBarnToggle({ horseId, horseName, shareNote }: { horseId: string; horseName: string; shareNote?: string }) {
  const { active, stables } = useWorkspace();
  const barn = active ?? stables[0] ?? null;
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!barn?.id) return;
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
        setLinked(!!row?.alreadyLinked);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [barn?.id, horseId]);

  if (!barn) return null;

  async function toggle() {
    if (!barn || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!linked) {
        await api.post("/api/inventory/link-my-horses", { ownerHorseIds: [horseId], ownership: "stable" }, { headers: { "X-Stayblz-Stable": barn.id } });
        setLinked(true);
      } else {
        setError("This horse stays in the barn until a manager unlinks it from barn records.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That horse couldn't be shared.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cm-share-barn">
      <label className="acct-toggle">
        <input type="checkbox" checked={linked} disabled={busy || linked} onChange={() => void toggle()} />
        <span>
          Share with {barn.name}
          <small>{linked ? "This horse is in the barn." : shareNote || "Adds this personal horse to the barn roster."}</small>
        </span>
      </label>
      {error ? <p className="cm-error" role="alert">{error}</p> : null}
      <span className="sr-only">{horseName}</span>
    </div>
  );
}
