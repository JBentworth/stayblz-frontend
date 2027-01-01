import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../../appTime";
import HorsePhoto from "../HorsePhoto";
import { stablePhotoUrl } from "../stablePhoto";
import { useStableApi } from "../../workspace";
import type { InventoryItem } from "../../types";
import HorseChallengeNominate from "../../challenge/HorseChallengeNominate";
import { displayHorseName } from "../../nominations/horseName";
import { racingAgeYears } from "../../share/racingAge";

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
const DUE = new Set(["farrierNext", "cogginsExpires", "healthCertOn"]);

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

const LONG = new Set(["markings", "emergency", "trainingNotes", "tack", "trainerNotes", "farrierNotes", "billingNote", "allergies", "turnout", "medications", "recentWork"]);

function textOf(details: TrainerDetails, key: string) {
  const value = details[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const TAB_ICON: Record<SectionId, string> = {
  identity: "M4 7h16M4 12h10M4 17h7",
  client: "M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM5 20a7 7 0 0 1 14 0",
  care: "M12 3c2 4 6 5 6 10a6 6 0 0 1-12 0c0-5 4-6 6-10z",
  health: "M12 4v16M4 12h16",
  training: "M4 18l6-6 4 4 6-8",
  notes: "M6 4h9l3 3v13H6z",
};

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
  const [statusOpen, setStatusOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [foalYear, setFoalYear] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const details = item.trainer ?? {};
  const status = textOf(details, "status") || item.status || "Set status";
  const phone = textOf(details, "phone");
  const email = textOf(details, "email");
  const year = typeof details.foalYear === "number" ? details.foalYear : linked?.foalYear ?? null;
  const age = year ? racingAgeYears(year) : item.age > 0 ? item.age : null;
  const barnName = textOf(details, "barnName");
  const registered = displayHorseName(linked?.name || item.horseName, {
    sire: item.sire || linked?.sire,
    dam: item.dam || linked?.dam,
    foalYear: year,
    color: item.coatColor || linked?.color,
    sex: item.sex || linked?.sex,
    barnName,
  });
  const meta = [item.breed || linked?.breed, item.sex || linked?.sex, age ? (age === 1 ? "1 yr" : `${age} yrs`) : ""].filter(Boolean).join(" · ");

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
      setStatusOpen(false);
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

  const groups = cardsFor(section, details, item, linked, tracking, age);

  return (
    <div className="inv-page">
      <section className="cm-horse-hero gx-glass">
        <div className="cm-gallery">
          <div className="cm-gallery-main">
            {item.photoVersion ? (
              <img src={stablePhotoUrl(item.id, item.photoVersion)} alt="" />
            ) : (
              <span className="inv-portrait">
                <HorsePhoto horseId={item.id} name={item.horseName} size={220} coat={item.coatColor} mane={item.maneColor} blaze={item.blaze} />
              </span>
            )}
          </div>
        </div>
        <div className="cm-horse-identity">
          <div className="cm-horse-identity-top">
            <span className="cm-tag">{barnName || "Barn record"}</span>
            {linked?.papers && <span className="cm-tag">{linked.papers}</span>}
          </div>
          <h1>{registered}</h1>
          {meta && <p className="cm-horse-sub">{meta}</p>}
          <div className="inv-status">
            {canEdit ? (
              <button type="button" className="inv-status-btn" aria-expanded={statusOpen} aria-haspopup="listbox" onClick={() => setStatusOpen((open) => !open)}>
                {status}
              </button>
            ) : (
              <span className="inv-status-btn">{status}</span>
            )}
            {statusOpen && canEdit && (
              <div className="inv-status-menu" role="listbox" aria-label="Status">
                {STATUSES.map((choice) => (
                  <button key={choice} type="button" role="option" aria-selected={status === choice} disabled={busy} onClick={() => void save({ status: choice })}>
                    {choice}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="cm-horse-actions">
            {canEdit && (
              <button type="button" className="cm-btn cm-btn-primary" onClick={onEditHorse}>
                Edit horse
              </button>
            )}
            {item.ownership === "client" && canEdit && (
              <Link className="cm-btn" to="/workspace/billing/clients">
                Client billing
              </Link>
            )}
          </div>
        </div>
      </section>

      <HorseChallengeNominate
        horseId={item.ownerHorseId || item.id}
        horseName={registered}
        sireName={item.sire || linked?.sire}
        canNominate={canEdit}
        signedIn
      />

      <nav className="inv-tabs" aria-label="Horse details">
        {SECTIONS.map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={section === row.id}
            onClick={() => {
              setSection(row.id);
              setEditing(false);
            }}
          >
            <Icon d={TAB_ICON[row.id]} />
            {row.label}
          </button>
        ))}
      </nav>

      <section className="cm-card gx-glass" aria-labelledby={`inv-${section}`}>
        <div className="cm-card-head">
          <h2 id={`inv-${section}`}>{SECTIONS.find((row) => row.id === section)?.label}</h2>
          {canEdit && !editing && (
            <button type="button" className="cm-btn" onClick={openEditor}>
              {groups.length ? "Edit" : "Add details"}
            </button>
          )}
        </div>
        {section === "notes" && <p className="inv-private">Private trainer notes stay on this barn record. Nothing here is emailed or sent to the client.</p>}
        {section === "client" && (
          <div className="inv-client">
            <p>
              {item.ownership === "client" ? item.clientName || "Client name not added" : "Stable-owned"}
              {item.stable ? ` · ${item.stable}` : ""}
              {item.acquiredAt ? ` · Arrived ${fmtDay(item.acquiredAt)}` : ""}
            </p>
            {(phone || email) && (
              <div className="inv-contact">
                {phone && (
                  <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
                    <Icon d="M6 4h3l2 4-2 1a12 12 0 0 0 6 6l1-2 4 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
                    Call
                  </a>
                )}
                {email && (
                  <a href={`mailto:${email}`}>
                    <Icon d="M4 6h16v12H4zM4 7l8 6 8-6" />
                    Email
                  </a>
                )}
                {phone && (
                  <button type="button" onClick={() => void copy(phone, "Phone")}>
                    <Icon d="M8 8h10v10H8zM6 6h10" />
                    Copy phone
                  </button>
                )}
                {email && (
                  <button type="button" onClick={() => void copy(email, "Email")}>
                    <Icon d="M8 8h10v10H8zM6 6h10" />
                    Copy email
                  </button>
                )}
              </div>
            )}
            {copied && <p role="status">{copied} copied.</p>}
          </div>
        )}
        {!editing && groups.length === 0 && <p className="inv-empty">Nothing saved in this section yet.</p>}
        {!editing && groups.length > 0 && (
          <div className="inv-tiles">
            {groups.map((group) => (
              <article key={group.title} className="inv-tile">
                <h3>{group.title}</h3>
                <dl className="cm-facts">
                  {group.rows.map(([label, value, due]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd className={due ? "inv-due" : undefined}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        )}
        {section === "training" && item.ownerHorseId && (
          <p className="inv-more">
            <Link to={`/community/horses/${item.ownerHorseId}`}>Owner's horse page</Link>
            <span> for nominations, workouts, and documents.</span>
          </p>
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
              <label>
                Foal year
                <input inputMode="numeric" value={foalYear} onChange={(event) => setFoalYear(event.target.value)} placeholder="2022" />
              </label>
            )}
            {FIELDS[section].map((field) => (
              <label key={field.key}>
                {field.label}
                {LONG.has(field.key) ? (
                  <textarea value={draft[field.key] ?? ""} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} rows={3} />
                ) : (
                  <input value={draft[field.key] ?? ""} placeholder={field.hint} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
                )}
              </label>
            ))}
            {error && (
              <p className="inv-error" role="alert">
                {error}
              </p>
            )}
            <div className="cm-horse-actions">
              <button type="submit" className="cm-btn cm-btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
              <button type="button" className="cm-btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function cardsFor(
  section: SectionId,
  details: TrainerDetails,
  item: InventoryItem,
  linked: LinkedHorse | null,
  tracking: HorseTracking,
  age: number | null,
) {
  const own = (key: string) => textOf(details, key);
  const keep = (rows: [string, string, boolean?][]) => rows.filter((row) => row[1]) as [string, string, boolean?][];
  if (section === "identity") {
    return [
      {
        title: "Registration",
        rows: keep([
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
        ]),
      },
      {
        title: "Pedigree",
        rows: keep([
          ["Sire", own("sire") || linked?.sire || item.sire || ""],
          ["Dam", own("dam") || linked?.dam || item.dam || ""],
          ["Broodmare sire", own("damSire") || linked?.damSire || item.damSire || ""],
        ]),
      },
    ].filter((group) => group.rows.length);
  }
  if (section === "client") {
    const rows = keep([
      ["Stall", own("stall")],
      ["Location", tracking?.location || linked?.location || ""],
      ["Billing note", own("billingNote")],
    ]);
    return rows.length ? [{ title: "At the barn", rows }] : [];
  }
  if (section === "training") {
    const rows = keep([
      ...FIELDS.training.map((field) => [field.label, own(field.key)] as [string, string]),
      ["Last workout", tracking?.lastWorkout || ""],
      ["Next race", tracking?.nextRace || ""],
    ]);
    return rows.length ? [{ title: "Work", rows }] : [];
  }
  if (section === "notes") {
    const rows = keep([["Note", own("trainerNotes")]]);
    const about = linked?.about ? [{ title: "From the owner's horse page", rows: [["About", linked.about] as [string, string]] }] : [];
    return [...(rows.length ? [{ title: "Barn notes", rows }] : []), ...about];
  }
  const rows = FIELDS[section].map((field) => [field.label, own(field.key), DUE.has(field.key)] as [string, string, boolean]).filter((row) => row[1]);
  const title = section === "care" ? "Feed and farrier" : "Vet and health";
  return rows.length ? [{ title, rows }] : [];
}
