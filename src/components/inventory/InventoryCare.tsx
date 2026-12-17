import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../../appTime";
import HorsePhoto from "../HorsePhoto";
import { stablePhotoUrl } from "../stablePhoto";
import { useStableApi } from "../../workspace";
import type { InventoryItem } from "../../types";

export type TrainerDetails = Record<string, string | number>;
export type LinkedHorse = {
  name: string | null;
  breed: string | null;
  sex: string | null;
  foalYear: number | null;
  color: string | null;
  sire: string | null;
  dam: string | null;
  damSire: string | null;
  registrationNumber: string | null;
  registry: string | null;
  papers: string | null;
  location: string | null;
  about: string | null;
};
export type HorseTracking = {
  status: string;
  lastWorkout: string;
  nextRace: string;
  location: string;
  trainer: string;
} | null;

const SECTIONS = [
  { id: "identity", label: "Identity" },
  { id: "client", label: "Client" },
  { id: "care", label: "Care" },
  { id: "health", label: "Health" },
  { id: "training", label: "Training" },
  { id: "notes", label: "Notes" },
] as const;

const STATUSES = ["In training", "Racing", "Layup", "Turned out", "Shipped", "Resting"];

type SectionId = (typeof SECTIONS)[number]["id"];

const FIELDS: Record<SectionId, { key: string; label: string; hint?: string }[]> = {
  identity: [
    { key: "barnName", label: "Barn name" },
    { key: "color", label: "Color" },
    { key: "markings", label: "Markings" },
    { key: "registrationNumber", label: "Registration number" },
    { key: "microchip", label: "Microchip" },
    { key: "tattoo", label: "Tattoo" },
    { key: "sire", label: "Sire" },
    { key: "dam", label: "Dam" },
    { key: "damSire", label: "Broodmare sire" },
  ],
  client: [
    { key: "phone", label: "Phone" },
    { key: "email", label: "Email" },
    { key: "stall", label: "Stall" },
    { key: "billingNote", label: "Day rate or billing note" },
  ],
  care: [
    { key: "feedAm", label: "AM feed" },
    { key: "feedPm", label: "PM feed" },
    { key: "hay", label: "Hay" },
    { key: "supplements", label: "Supplements" },
    { key: "allergies", label: "Allergies and restrictions" },
    { key: "turnout", label: "Turnout and exercise" },
    { key: "farrierLast", label: "Last shod", hint: "YYYY-MM-DD" },
    { key: "farrierNext", label: "Next farrier", hint: "YYYY-MM-DD" },
    { key: "farrierNotes", label: "Shoeing notes" },
  ],
  health: [
    { key: "cogginsOn", label: "Coggins date", hint: "YYYY-MM-DD" },
    { key: "cogginsExpires", label: "Coggins expires", hint: "YYYY-MM-DD" },
    { key: "healthCertOn", label: "Health certificate", hint: "YYYY-MM-DD" },
    { key: "vaccinations", label: "Vaccinations" },
    { key: "deworming", label: "Deworming" },
    { key: "dental", label: "Dental" },
    { key: "medications", label: "Medications and withdrawal" },
    { key: "vetName", label: "Vet" },
    { key: "vetPhone", label: "Vet phone" },
    { key: "emergency", label: "Emergency care" },
  ],
  training: [
    { key: "discipline", label: "Discipline" },
    { key: "trainingNotes", label: "Training notes" },
    { key: "tack", label: "Tack" },
    { key: "recentWork", label: "Recent work" },
  ],
  notes: [{ key: "trainerNotes", label: "Private trainer notes" }],
};

function textOf(details: TrainerDetails, key: string) {
  const value = details[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export default function InventoryCare({
  item,
  linked,
  tracking,
  canEdit,
  onChange,
  onEditHorse,
}: {
  item: InventoryItem & { trainer?: TrainerDetails };
  linked: LinkedHorse | null;
  tracking: HorseTracking;
  canEdit: boolean;
  onChange: (item: InventoryItem & { trainer?: TrainerDetails }) => void;
  onEditHorse: () => void;
}) {
  const api = useStableApi();
  const [section, setSection] = useState<SectionId>("identity");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [foalYear, setFoalYear] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const details = item.trainer ?? {};
  const status = textOf(details, "status") || item.status;
  const phone = textOf(details, "phone");
  const email = textOf(details, "email");
  const year = typeof details.foalYear === "number" ? details.foalYear : linked?.foalYear ?? null;
  const age = year ? new Date().getFullYear() - year : item.age > 0 ? item.age : null;

  function openEditor() {
    const next: Record<string, string> = {};
    for (const field of FIELDS[section]) next[field.key] = textOf(details, field.key);
    setDraft(next);
    setFoalYear(year ? String(year) : "");
    setError("");
    setEditing(true);
  }

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const saved = await api.patch<{ item: InventoryItem & { trainer?: TrainerDetails } }>(`/api/inventory/${item.id}/trainer`, patch);
      onChange(saved.item);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Those details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied("");
    }
  }

  const facts = sectionFacts(section, details, item, linked, tracking, age);

  return (
    <div className="inv-page">
      <section className="inv-hero gx-glass">
        <div className="inv-photo">
          {item.photoVersion ? <img src={stablePhotoUrl(item.id, item.photoVersion)} alt="" /> : <HorsePhoto horseId={item.id} name={item.horseName} size={180} coat={item.coatColor} mane={item.maneColor} blaze={item.blaze} />}
        </div>
        <div className="inv-id">
          <p className="inv-kicker">{textOf(details, "barnName") || "Barn record"}</p>
          <h1>{linked?.name || item.horseName}</h1>
          <p>{[item.breed || linked?.breed, item.sex, age ? (age === 1 ? "1 yr" : `${age} yrs`) : ""].filter(Boolean).join(" · ")}</p>
          <p className="inv-status">{status || "Status not set"}</p>
          {canEdit && (
            <div className="inv-choices" role="group" aria-label="Status">
              {STATUSES.map((choice) => (
                <button key={choice} type="button" aria-pressed={status === choice} disabled={busy} onClick={() => void save({ status: choice })}>{choice}</button>
              ))}
            </div>
          )}
          <div className="inv-actions">
            {phone && <a className="inv-btn" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>Call</a>}
            {email && <a className="inv-btn" href={`mailto:${email}`}>Email</a>}
            {phone && <button type="button" className="inv-btn" onClick={() => void copy(phone, "Phone")}>Copy phone</button>}
            {email && <button type="button" className="inv-btn" onClick={() => void copy(email, "Email")}>Copy email</button>}
            {canEdit && <button type="button" className="inv-btn" onClick={onEditHorse}>Edit horse</button>}
            {item.ownership === "client" && canEdit && <Link className="inv-btn" to="/workspace/billing/clients">Client billing</Link>}
            {item.ownerHorseId && <Link className="inv-btn" to={`/community/horses/${item.ownerHorseId}`}>Owner's horse page</Link>}
          </div>
          {copied && <p role="status">{copied} copied.</p>}
        </div>
      </section>

      <div className="inv-sections" role="group" aria-label="Horse details">
        {SECTIONS.map((itemSection) => (
          <button key={itemSection.id} type="button" aria-pressed={section === itemSection.id} onClick={() => { setSection(itemSection.id); setEditing(false); }}>
            {itemSection.label}
          </button>
        ))}
      </div>

      <section className="inv-card gx-glass" aria-labelledby={`inv-${section}`}>
        <div className="inv-card-head">
          <h2 id={`inv-${section}`}>{SECTIONS.find((row) => row.id === section)?.label}</h2>
          {canEdit && !editing && <button type="button" className="inv-btn" onClick={openEditor}>Add or edit</button>}
        </div>
        {section === "identity" && linked?.papers && <p className="inv-papers">{linked.papers}</p>}
        {section === "notes" && <p className="inv-private">Private trainer notes stay on this barn record. Nothing here is emailed or sent to the client.</p>}
        {section === "client" && (
          <p>{item.ownership === "client" ? item.clientName || "Client name not added" : "Stable-owned"}{item.stable ? ` · ${item.stable}` : ""}{item.acquiredAt ? ` · Arrived ${fmtDay(item.acquiredAt)}` : ""}</p>
        )}
        {facts.length > 0 ? (
          <dl className="inv-facts">
            {facts.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        ) : !editing && (
          <p>{canEdit ? "Nothing saved in this section yet. Add the details you use in the barn." : "Nothing saved in this section yet."}</p>
        )}
        {editing && (
          <form
            className="inv-form"
            onSubmit={(event) => {
              event.preventDefault();
              const patch: Record<string, unknown> = { ...draft };
              if (section === "identity") patch.foalYear = foalYear.trim() ? Number(foalYear) : null;
              void save(patch);
            }}
          >
            {section === "identity" && (
              <label>Foal year<input inputMode="numeric" value={foalYear} onChange={(event) => setFoalYear(event.target.value)} placeholder="2022" /></label>
            )}
            {FIELDS[section].map((field) => (
              <label key={field.key}>
                {field.label}
                {field.key.endsWith("Notes") || field.key === "markings" || field.key === "emergency" || field.key === "trainingNotes" || field.key === "tack" || field.key === "trainerNotes" ? (
                  <textarea value={draft[field.key] ?? ""} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} rows={3} />
                ) : (
                  <input value={draft[field.key] ?? ""} placeholder={field.hint} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
                )}
              </label>
            ))}
            {error && <p className="inv-error" role="alert">{error}</p>}
            <div className="inv-actions">
              <button type="submit" className="inv-btn is-accent" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              <button type="button" className="inv-btn" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </form>
        )}
        {section === "notes" && linked?.about && (
          <div>
            <h3>From the owner's horse page</h3>
            <p>{linked.about}</p>
          </div>
        )}
        {section === "training" && tracking && (tracking.lastWorkout || tracking.nextRace) && (
          <dl className="inv-facts">
            {tracking.lastWorkout ? <div><dt>Last workout</dt><dd>{tracking.lastWorkout}</dd></div> : null}
            {tracking.nextRace ? <div><dt>Next race</dt><dd>{tracking.nextRace}</dd></div> : null}
          </dl>
        )}
      </section>
    </div>
  );
}

function sectionFacts(section: SectionId, details: TrainerDetails, item: InventoryItem, linked: LinkedHorse | null, tracking: HorseTracking, age: number | null): [string, string][] {
  const own = (key: string) => textOf(details, key);
  if (section === "identity") {
    return [
      ["Registered name", linked?.name || item.horseName],
      ["Barn name", own("barnName")],
      ["Breed", item.breed || linked?.breed || ""],
      ["Sex", item.sex || linked?.sex || ""],
      ["Age", age ? (age === 1 ? "1 yr" : `${age} yrs`) : ""],
      ["Foal year", typeof details.foalYear === "number" ? String(details.foalYear) : linked?.foalYear ? String(linked.foalYear) : ""],
      ["Color", own("color") || linked?.color || ""],
      ["Markings", own("markings")],
      ["Registration", own("registrationNumber") || linked?.registrationNumber || ""],
      ["Registry", linked?.registry || ""],
      ["Microchip", own("microchip")],
      ["Tattoo", own("tattoo")],
      ["Sire", own("sire") || linked?.sire || item.sire || ""],
      ["Dam", own("dam") || linked?.dam || item.dam || ""],
      ["Broodmare sire", own("damSire") || linked?.damSire || item.damSire || ""],
    ].filter(([, value]) => value) as [string, string][];
  }
  if (section === "client") {
    return [
      ["Phone", own("phone")],
      ["Email", own("email")],
      ["Stall", own("stall")],
      ["Location", tracking?.location || linked?.location || ""],
      ["Billing note", own("billingNote")],
    ].filter(([, value]) => value) as [string, string][];
  }
  const labels = Object.fromEntries(FIELDS[section].map((field) => [field.key, field.label]));
  return FIELDS[section].map((field) => [labels[field.key], own(field.key)] as [string, string]).filter(([, value]) => value);
}
