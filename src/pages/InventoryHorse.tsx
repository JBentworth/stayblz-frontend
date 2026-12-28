import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import HorseEditor from "../components/HorseEditor";
import InventoryCare, { type HorseTracking, type LinkedHorse, type TrainerDetails } from "../components/inventory/InventoryCare";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem } from "../types";
import "../components/community/community-glass.css";
import { HorseBarnBadge, HorseBarnPanel } from "../barn-view/HorseBarnLink";
import { useFeatures } from "../features/flags";
import "../components/stable-glass.css";

type Detail = InventoryItem & { trainer?: TrainerDetails };

/** One stable horse, with the barn's trainer record. A linked owner's horse still opens from here. */
export default function InventoryHorse() {
  const { horseId = "" } = useParams();
  const api = useStableApi();
  const { active } = useWorkspace();
  const [item, setItem] = useState<Detail | null>(null);
  const [linked, setLinked] = useState<LinkedHorse | null>(null);
  const [tracking, setTracking] = useState<HorseTracking>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const canEdit = active?.role === "owner" || active?.role === "manager";
  const flags = useFeatures();

  useEffect(() => {
    const controller = new AbortController();
    setItem(null);
    setError("");
    api
      .get<{ item: Detail; linked: LinkedHorse | null; tracking: HorseTracking }>(`/api/inventory/${horseId}`, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setItem(data.item);
        setLinked(data.linked);
        setTracking(data.tracking);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "This horse couldn't be opened.");
      });
    return () => controller.abort();
  }, [api, attempt, horseId]);

  if (error && !item) {
    return (
      <div className="inv-page">
        <p className="inv-error" role="alert">{error}</p>
        <Link className="cm-btn" to="/inventory">Back to inventory</Link>
      </div>
    );
  }
  if (!item) return <p className="loading">Loading this horse…</p>;

  return (
    <div className="cm cm-horse-page is-stable">
      {flags.barnView ? <HorseBarnBadge horseId={item.id} horseName={item.horseName} /> : null}
      <InventoryCare
        item={item}
        linked={linked}
        tracking={tracking}
        canEdit={canEdit}
        onChange={setItem}
        onEditHorse={() => setEditing(true)}
      />
      {flags.barnView ? <HorseBarnPanel horseId={item.id} horseName={item.horseName} /> : null}
      {editing && (
        <HorseEditor
          item={item}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setAttempt((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
