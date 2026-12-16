import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fmtDay } from "../appTime";
import HorseEditor from "../components/HorseEditor";
import HorsePhoto from "../components/HorsePhoto";
import { StatusBadge } from "../components/community/ui";
import { racingSexLabel, type HorseSex, type HorseStatus } from "../components/community/api";
import { stablePhotoUrl } from "../components/stablePhoto";
import HorseProfile, { type BarnContext } from "./HorseProfile";
import { inventoryReturn } from "./InventoryCards";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem } from "../types";
import "../components/community/community-glass.css";
import "../components/stable-glass.css";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const SEX: Record<string, HorseSex> = { colt: "colt", filly: "filly", mare: "mare", stallion: "stallion", gelding: "gelding", ridgling: "ridgling" };

function toneOf(status: string): HorseStatus {
  const key = status.trim().toLowerCase();
  if (key === "retired") return "retired";
  if (key === "resting") return "resting";
  if (key === "in training" || key === "training") return "training";
  if (key === "for sale") return "for_sale";
  return "racing";
}

function barnOf(item: InventoryItem, canEdit: boolean, onEdit: () => void): BarnContext {
  return {
    owner: item.ownership === "client" ? item.clientName || "Name not added" : "This stable",
    client: item.ownership === "client",
    status: item.status,
    stable: item.stable,
    acquired: item.acquiredAt ? fmtDay(item.acquiredAt) : "",
    valueLabel: item.valueUsd > 0 ? usd.format(item.valueUsd) : null,
    saddlecloth: item.saddlecloth > 0 ? item.saddlecloth : 0,
    canEdit,
    onEdit,
  };
}

/** One stable horse, on the same profile as My horses when the owner has linked it. */
export default function InventoryHorse() {
  const { horseId = "" } = useParams();
  const api = useStableApi();
  const { active } = useWorkspace();
  const [item, setItem] = useState<InventoryItem | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const canEdit = active?.role === "owner" || active?.role === "manager";

  useEffect(() => {
    const controller = new AbortController();
    setItem(null);
    setError("");
    api
      .get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal })
      .then((data) => {
        const found = (data.items ?? []).find((row) => row.id === horseId) ?? null;
        if (!controller.signal.aborted) {
          if (!found) setError("That horse isn't in this stable.");
          setItem(found);
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "This horse couldn't be opened.");
      });
    return () => controller.abort();
  }, [api, attempt, horseId]);

  if (error && !item) {
    return (
      <div className="cm">
        <p className="cm-error" role="alert">{error}</p>
        <Link className="cm-btn" to="/inventory">Back to inventory</Link>
      </div>
    );
  }
  if (!item) return <p className="loading">Loading this horse…</p>;

  const editor = editing ? (
    <HorseEditor
      item={item}
      onClose={() => setEditing(false)}
      onSaved={() => {
        setEditing(false);
        setAttempt((n) => n + 1);
      }}
    />
  ) : null;

  if (item.ownerHorseId) {
    return (
      <>
        <p className="sg-profile-back"><Link to={inventoryReturn()}>Inventory</Link></p>
        <HorseProfile profileId={item.ownerHorseId} barn={barnOf(item, canEdit, () => setEditing(true))} />
        {editor}
      </>
    );
  }

  const sex = SEX[item.sex.trim().toLowerCase()];
  const years = item.age > 0 ? item.age : null;
  const age = years === null ? "" : years === 1 ? "1 yr" : `${years} yrs`;
  const sexLabel = sex ? racingSexLabel(sex, years) : item.sex;
  const photo = item.photoVersion ? stablePhotoUrl(item.id, item.photoVersion) : null;
  const lines = [
    ["Breed", item.breed],
    ["Sex", sexLabel],
    ["Age", age],
    ["Sire", item.sire ?? ""],
    ["Dam", item.dam ?? ""],
    ["Dam Sire", item.damSire ?? ""],
  ].filter(([, value]) => value);

  return (
    <div className="cm cm-horse-page is-stable">
      <p className="sg-profile-back"><Link to={inventoryReturn()}>Inventory</Link></p>
      <section className="cm-horse-hero gx-glass">
        <div className="cm-gallery">
          <div className="cm-gallery-main">
            {photo ? <img src={photo} alt="" /> : <HorsePhoto horseId={item.id} name={item.horseName} size={220} coat={item.coatColor} mane={item.maneColor} blaze={item.blaze} />}
          </div>
        </div>
        <div className="cm-horse-identity">
          <h1>{item.horseName}</h1>
          <p className="cm-horse-sub">{[item.breed, sexLabel, age].filter(Boolean).join(" · ")}</p>
          <div className="sg-stable-summary gx-glass">
            <StatusBadge status={toneOf(item.status)} label={item.status} />
            <p>
              {item.ownership === "client" ? <><span className="cm-tag">Client</span> {item.clientName || "Name not added"}</> : "Stable-owned"}
              {item.stable ? ` · ${item.stable}` : ""}
              {item.acquiredAt ? ` · Acquired ${fmtDay(item.acquiredAt)}` : ""}
              {item.valueUsd > 0 ? ` · ${usd.format(item.valueUsd)}` : ""}
            </p>
            {canEdit && (
              <button type="button" className="cm-btn" onClick={() => setEditing(true)}>Edit stable record</button>
            )}
          </div>
        </div>
      </section>
      {lines.length > 0 && (
        <section className="cm-card gx-glass" aria-label="Pedigree">
          <h2>Details</h2>
          <dl className="cm-facts">
            {lines.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
      )}
      {editor}
    </div>
  );
}
