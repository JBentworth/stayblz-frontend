import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "../ui/Confirm";
import {
  SEX_LABELS,
  STATUS_LABELS,
  SURFACE_LABELS,
  community,
  errorText,
  horseImageUrl,
  money,
  ordinal,
  uploadHorseImage,
  uploadHorseVideo,
  horseMediaPicture,
  MAX_HORSE_VIDEOS,
  type HorseDetail,
  type HorseInput,
  type HorseSex,
  type HorseStatus,
  type HorseStats,
  type HorseVisibility,
  type RaceRecord,
  type RecordInput,
  type Surface,
} from "./api";
import HorseOwners from "./HorseOwners";
import { Icon, StatusBadge } from "./ui";
import { usDistance } from "../stayblz-data/usDistance";
import { zoneDateInput, fmtDay } from "../../appTime";
import { horseFieldDomId } from "./horseField";
import FoalingStatePicker from "./FoalingStatePicker";
import { foalingStateLabel } from "./foalingStates";
import PublicFactsFill from "../../horses/PublicFactsFill";
import { careerView, honestStatLabels } from "../../horses/careerSummary";
import { horseCareerSummaryOn, useFeatures } from "../../features/flags";
import HorseAiFill from "../../horses/HorseAiFill";
import { FindHorseButton, PublicLookupNotice } from "../../horses/PublicLookupNotice";
import { foalingStateCode, sexCode, yearFrom, type PublicProfile } from "../../horses/publicProfile";
import { usePublicHorseLookup, type LookupSlot } from "../../horses/usePublicHorseLookup";

type Tab = "details" | "photos" | "records" | "owners";

const SENT_FOR_APPROVAL = "Sent to the other owners. It shows once one of them accepts it.";
const ABOUT_MAX = 4000;
const EMPTY_STATS: HorseStats = { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null };

function withHorseStats<T extends { stats?: HorseStats | null }>(horse: T): T & { stats: HorseStats } {
  return { ...horse, stats: horse.stats ?? EMPTY_STATS };
}

const blankHorse: HorseInput = {
  name: "",
  breed: "",
  sex: "",
  foaledYear: null,
  color: "",
  sire: "",
  dam: "",
  damSire: "",
  status: "racing",
  trainer: "",
  location: "",
  stateBred: "",
  inFoalTo: "",
  coverDate: "",
  description: "",
  visibility: "inherit",
  registrationNumber: "",
};
const toInput = (h: HorseDetail): HorseInput => ({
  name: h.name,
  breed: h.breed,
  sex: h.sex,
  foaledYear: h.foaledYear,
  color: h.color,
  sire: h.sire,
  dam: h.dam,
  damSire: h.damSire ?? "",
  status: h.status,
  trainer: h.trainer,
  location: h.location,
  stateBred: h.stateBred || h.foalingState || "",
  inFoalTo: h.inFoalTo || "",
  coverDate: h.coverDate || "",
  description: h.description,
  visibility: h.visibility ?? "inherit",
  registrationNumber: h.registrationNumber ?? "",
});
const same = (a: HorseInput, b: HorseInput) => (Object.keys(a) as (keyof HorseInput)[]).every((k) => a[k] === b[k]);

/** An API that has not shipped damSire yet must not receive the field on an empty save. */
function pedigreeBody(input: HorseInput, damSireKnown: boolean): HorseInput {
  const next = { ...input };
  const registration = (next.registrationNumber ?? "").trim();
  if (registration) next.registrationNumber = registration;
  else delete next.registrationNumber;
  if (damSireKnown || (next.damSire ?? "").trim()) return next;
  const { damSire: _omit, ...rest } = next;
  return rest;
}

const VISIBILITY: { value: HorseVisibility; label: string; hint: string; icon: ReactNode }[] = [
  { value: "inherit", label: "Inventory default", hint: "Follow my inventory setting", icon: <Icon.Horse /> },
  { value: "members", label: "Everyone", hint: "All Stayblz members", icon: <Icon.Globe /> },
  { value: "followers", label: "Followers", hint: "People who follow me", icon: <Icon.Users /> },
  { value: "private", label: "Only me", hint: "Hidden from others", icon: <Icon.Lock /> },
];

/**
 * Add or edit one of your horses in three steps: details, photos, race records.
 * A new horse is saved first; photos and race records unlock right after.
 */
export default function HorseEditor({
  horseId,
  startTab = "details",
  focusField,
  onClose,
  onChanged,
  onRemoved,
}: {
  horseId: string | null;
  startTab?: Tab;
  focusField?: string;
  onClose: () => void;
  onChanged: (horse: HorseDetail) => void;
  onRemoved: (id: string) => void;
}) {
  const confirm = useConfirm();
  const flags = useFeatures();
  const careerOn = horseCareerSummaryOn(flags);
  const [id, setId] = useState(horseId);
  const [horse, setHorse] = useState<HorseDetail | null>(null);
  const [tab, setTab] = useState<Tab>(horseId ? startTab : "details");
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  async function requestClose() {
    if (dirty) {
      const sure = await confirm({
        title: "Discard unsaved changes?",
        message: "Your changes to this horse's details haven't been saved.",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing",
        tone: "danger",
      });
      if (!sure) return;
    }
    onClose();
  }
  const closeRefFn = useRef(requestClose);
  closeRefFn.current = requestClose;

  useEffect(() => {
    // A new horse starts in the name field (autoFocus); an existing one starts on Close.
    if (horseId && !focusField) closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // AI Fill and billing sheets sit above this editor; Escape closes those first.
      if (document.querySelector(".haf-pop, .modal-overlay")) return;
      void closeRefFn.current();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let live = true;
    community
      .horse(id)
      .then((r) => live && setHorse(withHorseStats(r.horse)))
      .catch((e) => live && setLoadError(errorText(e, "This horse couldn't be loaded.")));
    return () => {
      live = false;
    };
  }, [id]);

  const changed = (next: HorseDetail) => {
    setHorse(next);
    onChanged(next);
  };

  async function remove() {
    if (!horse) return;
    const sure = await confirm({
      title: `Remove ${horse.name}?`,
      message: "The horse, its photos and race records are deleted. Posts that tagged it stay, without the link. This can't be undone.",
      confirmLabel: "Remove horse",
      cancelLabel: "Keep horse",
      tone: "danger",
    });
    if (!sure) return;
    try {
      await community.removeHorse(horse.id);
      onRemoved(horse.id);
      onClose();
    } catch (e) {
      setLoadError(errorText(e, "The horse couldn't be removed."));
    }
  }

  async function go(next: Tab) {
    if (next === tab || (!id && next !== "details")) return;
    if (dirty) {
      const sure = await confirm({
        title: "Leave without saving?",
        message: "Your changes to the details haven't been saved yet.",
        confirmLabel: "Leave",
        cancelLabel: "Stay",
      });
      if (!sure) return;
      setDirty(false);
    }
    setTab(next);
  }

  const steps: { key: Tab; n: string; label: string; short: string; icon: ReactNode; meta?: string }[] = [
    { key: "details", n: "01", label: "Details", short: "Details", icon: <Icon.Edit /> },
    { key: "photos", n: "02", label: "Photos", short: "Photos", icon: <Icon.Photo />, meta: horse ? `${horse.images.length}/12` : undefined },
    { key: "records", n: "03", label: "Race records", short: "Races", icon: <Icon.Flag />, meta: horse ? String(Math.max(horse.records.filter((race) => !race.earningsSummary).length, horse.stats?.starts ?? 0)) : undefined },
    {
      key: "owners",
      n: "04",
      label: "Owners",
      short: "Owners",
      icon: <Icon.Users />,
      meta: horse ? (horse.pendingChanges ? `${horse.pendingChanges} to approve` : String(1 + (horse.coOwners ?? 0))) : undefined,
    },
  ];
  const cover = horse?.coverImageId ? horseImageUrl(horse.coverImageId) : null;

  return createPortal(
    <div className="cm-sheet-wrap gx-layer">
      <button type="button" className="cm-scrim" tabIndex={-1} aria-label="Close" onClick={() => void requestClose()} />
      <section className="cm-sheet cm-editor gx-glass" role="dialog" aria-modal="true" aria-labelledby="cm-editor-title">
        <span className="cm-sheet-grip" aria-hidden="true" />
        <header className="cm-ed-head">
          <span className="cm-ed-thumb" aria-hidden="true">
            {cover ? <img src={cover} alt="" /> : <Icon.Horse />}
          </span>
          <div className="cm-ed-title">
            <span className="cm-ed-kicker">
              <span className="cm-ed-led" aria-hidden="true" />
              {id ? (horse?.role === "coowner" ? "Edit co-owned horse" : "Edit horse") : "New horse"}
              {horse && <span className="cm-ed-id">#{horse.id.slice(0, 6).toUpperCase()}</span>}
            </span>
            <h2 id="cm-editor-title">{horse?.name || (id ? "Loading…" : "Add a horse")}</h2>
            {horse ? (
              <div className="cm-ed-meta">
                <StatusBadge status={horse.status} />
                <span>{careerOn ? honestStatLabels(careerView(horse, true)).starts : `${horse.stats?.starts ?? 0} starts`}</span>
                <span>{careerOn ? `${honestStatLabels(careerView(horse, true)).wins} wins` : `${horse.stats?.wins ?? 0} wins`}</span>
                <span className="is-money">{careerOn ? honestStatLabels(careerView(horse, true)).earnings : money(horse.stats?.earningsCents ?? 0)}</span>
              </div>
            ) : (
              !id && <p className="cm-ed-sub">Start with the basics. Photos and race records come next.</p>
            )}
          </div>
          <div className="cm-ed-head-actions">
            <div id="horse-ai-fill-slot" className="cm-ed-ai-slot" />
            <button ref={closeRef} type="button" className="cm-icon-btn cm-ed-close" aria-label="Close" onClick={() => void requestClose()}>
              <Icon.Close />
            </button>
          </div>
        </header>

        <nav className="cm-steps" aria-label="Horse sections">
          {steps.map((s) => {
            const locked = !id && s.key !== "details";
            return (
              <button
                key={s.key}
                type="button"
                className={`cm-step${tab === s.key ? " is-active" : ""}${locked ? " is-locked" : ""}`}
                aria-current={tab === s.key ? "step" : undefined}
                disabled={locked}
                title={locked ? "Save the details first" : undefined}
                onClick={() => void go(s.key)}
              >
                <span className="cm-step-n">{locked ? <Icon.Lock /> : s.n}</span>
                <span className="cm-step-text">
                  <strong><span className="cm-step-long">{s.label}</span><span className="cm-step-short">{s.short}</span></strong>
                  {s.meta && <small>{s.meta}</small>}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="cm-sheet-body">
          {loadError && <p className="cm-error" role="alert">{loadError}</p>}
          {tab === "details" && (id ? horse : true) && (
            <DetailsForm
              key={horse?.id ?? "new"}
              horse={horse}
              isNew={!id}
              focusField={focusField}
              onDirty={setDirty}
              onSaved={(saved, isNew) => {
                setDirty(false);
                const next = withHorseStats(saved);
                changed(next);
                if (isNew) {
                  setId(next.id);
                  setTab("photos");
                }
              }}
              onRemove={id && horse?.role !== "coowner" ? remove : undefined}
            />
          )}
          {tab === "photos" && horse && <PhotosPanel horse={horse} onChange={changed} />}
          {tab === "records" && horse && <RecordsPanel horse={horse} onChange={changed} />}
          {tab === "owners" && horse && (
            <HorseOwners
              horse={horse}
              onChange={changed}
              onLeft={(left) => {
                onRemoved(left);
                onClose();
              }}
            />
          )}
          {id && !horse && !loadError && (
            <div className="cm-ed-loading" role="status"><span className="cm-spinner" /> Loading horse…</div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}

/* ============================== Shared bits ============================== */

function Section({ n, title, hint, children }: { n: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="cm-fs">
      <legend className="cm-fs-head">
        <span className="cm-fs-n">{n}</span>
        <span className="cm-fs-title">{title}</span>
        {hint && <span className="cm-fs-hint">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

function Chips<T extends string>({
  name,
  value,
  options,
  onChange,
  tone,
}: {
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  tone?: boolean;
}) {
  return (
    <div className="cm-chips" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <label key={o.value || "none"} className={`cm-chip-opt${value === o.value ? " is-on" : ""}${tone ? ` is-${o.value}` : ""}`}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          {tone && <span className="cm-chip-dot" aria-hidden="true" />}
          {o.label}
        </label>
      ))}
    </div>
  );
}

/* ============================== 01 Details ============================== */

function forSave(
  input: HorseInput,
  had: { stateBred: boolean; inFoalTo: boolean; coverDate: boolean },
  mare: boolean,
): HorseInput {
  const next = { ...input };
  const state = (next.stateBred ?? "").trim().toUpperCase();
  if (!state && !had.stateBred) delete next.stateBred;
  else next.stateBred = state;
  if (!mare) {
    delete next.inFoalTo;
    delete next.coverDate;
    return next;
  }
  const stallion = (next.inFoalTo ?? "").trim();
  if (!stallion && !had.inFoalTo) delete next.inFoalTo;
  else next.inFoalTo = stallion;
  const cover = (next.coverDate ?? "").trim();
  if (!cover && !had.coverDate) delete next.coverDate;
  else next.coverDate = cover;
  return next;
}

function slot(
  id: string,
  label: string,
  read: () => string,
  write: (value: string) => void,
  pick: (profile: PublicProfile) => string,
  show?: (value: string) => string,
): LookupSlot {
  return { id, label, blank: () => !read().trim(), read, write, pick, show };
}

function DetailsForm({
  horse,
  isNew,
  focusField,
  onSaved,
  onRemove,
  onDirty,
}: {
  horse: HorseDetail | null;
  isNew: boolean;
  focusField?: string;
  onSaved: (h: HorseDetail, isNew: boolean) => void;
  onRemove?: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const initial = horse ? toInput(horse) : blankHorse;
  const [base, setBase] = useState(initial);
  const [f, setF] = useState<HorseInput>(initial);
  const [share, setShare] = useState(true);
  const [shareText, setShareText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [sent, setSent] = useState(false);
  const aboutRef = useRef<HTMLTextAreaElement>(null);
  const coOwner = horse?.role === "coowner";
  const dirty = !same(f, base) || (isNew && !!f.name.trim());
  useEffect(() => onDirty(!same(f, base)), [f, base, onDirty]);
  const set = <K extends keyof HorseInput>(k: K, v: HorseInput[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setSaved(false);
    setSent(false);
  };
  const [phoneLookup, setPhoneLookup] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setPhoneLookup(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const lookup = usePublicHorseLookup({
    enabled: isNew,
    auto: !phoneLookup,
    name: f.name,
    hints: () => ({
      breed: f.breed,
      sire: f.sire,
      dam: f.dam,
      foalingYear: f.foaledYear,
      sex: f.sex,
      color: f.color,
    }),
    slots: [
      slot("breed", "Breed", () => f.breed, (value) => set("breed", value), (profile) => profile.fields.breed || ""),
      slot("color", "Color", () => f.color, (value) => set("color", value), (profile) => profile.fields.color || ""),
      slot("foaledYear", "Foaling year", () => (f.foaledYear ? String(f.foaledYear) : ""), (value) => set("foaledYear", Number(value)), (profile) => yearFrom(profile.fields.foalingYear || profile.fields.foalingDate || "")),
      slot("sex", "Sex", () => f.sex, (value) => set("sex", value as HorseSex), (profile) => sexCode(profile.fields.sex || ""), (value) => SEX_LABELS[value as HorseSex] || value),
      slot("sire", "Sire", () => f.sire, (value) => set("sire", value), (profile) => profile.fields.sire || ""),
      slot("dam", "Dam", () => f.dam, (value) => set("dam", value), (profile) => profile.fields.dam || ""),
      slot("damSire", "Dam sire", () => f.damSire ?? "", (value) => set("damSire", value), (profile) => profile.fields.damSire || ""),
      slot("trainer", "Trainer", () => f.trainer, (value) => set("trainer", value), (profile) => profile.fields.trainer || ""),
      slot("stateBred", "Foaled in", () => f.stateBred ?? "", (value) => set("stateBred", value), (profile) => foalingStateCode(profile.fields.foaledIn || ""), (value) => foalingStateLabel(value)),
      slot("description", "About", () => f.description, (value) => set("description", value), (profile) => profile.suggestedBio),
      slot("registrationNumber", "Registration Number", () => f.registrationNumber ?? "", (value) => set("registrationNumber", value), (profile) => profile.fields.registrationNumber || ""),
    ],
  });
  const thisYear = new Date().getFullYear();
  const had = {
    stateBred: Boolean(horse?.stateBred || horse?.foalingState),
    inFoalTo: Boolean(horse?.inFoalTo),
    coverDate: Boolean(horse?.coverDate),
  };
  useEffect(() => {
    if (!focusField) return;
    const el = document.getElementById(horseFieldDomId(focusField));
    el?.scrollIntoView({ block: "center" });
    if (el instanceof HTMLElement) el.focus();
  }, [focusField]);
  useEffect(() => {
    const el = aboutRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 160), 420)}px`;
  }, [f.description]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const mare = f.sex === "mare";
      const state = (f.stateBred ?? "").trim();
      if (state && !/^[A-Za-z]{2}$/.test(state)) {
        setError("Foaling state is a two-letter code.");
        setBusy(false);
        return;
      }
      const cover = (f.coverDate ?? "").trim();
      if (mare && cover && !/^\d{4}-\d{2}-\d{2}$/.test(cover)) {
        setError("Cover date is YYYY-MM-DD.");
        setBusy(false);
        return;
      }
      if (isNew) {
        const r = await community.createHorse({ ...pedigreeBody(forSave(f, had, mare), false), share, shareText });
        onSaved(withHorseStats({ ...r.horse, images: [], records: [], owner: { id: r.horse.ownerId, name: "", headline: "", isFollowing: false, me: true } }), true);
      } else if (horse) {
        const r = await community.updateHorse(horse.id, pedigreeBody(forSave(f, had, mare), "damSire" in horse));
        if (r.pending) {
          // Nothing changed yet: the form goes back to the horse as it is.
          setF(base);
          setSent(true);
          onSaved({ ...horse, ...r.horse }, false);
        } else {
          setBase(f);
          onSaved({ ...horse, ...r.horse }, false);
          setSaved(true);
        }
      }
    } catch (err) {
      setError(errorText(err, "The horse couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  // Linked to race data: those details update from it (the server keeps them as they are).
  const locked = !!horse?.raceData;
  const papersLocked = !!horse?.breedConfirmed || !!horse?.registryDocumented;
  const breedLocked = locked || papersLocked;
  return (
    <form className="cm-ed-form" onSubmit={submit} noValidate>
      <HorseAiFill
        form={f}
        locks={{ breed: breedLocked, raceData: locked }}
        initialStatus={base.status}
        onForm={(next) => {
          setF(next);
          setSaved(false);
          setSent(false);
        }}
        onMatched={() => lookup.dismissQuietNote()}
        onTransient={() => lookup.dismissQuietNote()}
        onStart={() => {
          if (phoneLookup) void lookup.run(true);
        }}
      />
      {horse?.mine ? (
        <PublicFactsFill
          horse={horse}
          onSaved={(saved) => {
            const next = toInput(saved);
            setBase(next);
            setF(next);
            onSaved(saved, false);
          }}
        />
      ) : null}
      {locked && (
        <p className="cm-muted cm-ed-locked" role="note">
          Linked to race data ({horse!.raceData!.name}): breed, year foaled, sex, sire, dam and trainer update from it.
        </p>
      )}
      <Section n="01" title="Identity">
        <div className="cm-ed-grid">
          <div className={`cm-field cm-span-all pf-name-block${focusField === "name" ? " is-target" : ""}`}>
            <span id="horse-name-label">Registered name <em>*</em></span>
            <div className="pf-name-row">
              <input
                id="horse-field-name"
                aria-labelledby="horse-name-label"
                value={f.name}
                maxLength={80}
                required
                autoFocus={isNew && !focusField}
                onChange={(e) => set("name", e.target.value)}
                onBlur={isNew ? lookup.onBlur : undefined}
                placeholder="e.g. Midnight Ledger"
              />
              {isNew ? (
                <FindHorseButton disabled={lookup.busy || f.name.trim().length < 3} onClick={() => void lookup.run(true)} />
              ) : null}
            </div>
            {isNew ? <PublicLookupNotice busy={lookup.busy} note={lookup.note} found={lookup.found} onUndo={lookup.undo} /> : null}
          </div>
          <label className={`cm-field${focusField === "registrationNumber" || focusField === "registration" ? " is-target" : ""}`}>
            <span>Registration Number</span>
            <input
              id="horse-field-registrationNumber"
              value={f.registrationNumber ?? ""}
              maxLength={40}
              onChange={(e) => set("registrationNumber", e.target.value)}
              placeholder="e.g. 4847210"
            />
          </label>
          <label className={`cm-field${focusField === "breed" ? " is-target" : ""}`}>
            <span>Breed</span>
            <input id="horse-field-breed" value={f.breed} maxLength={60} list="cm-breeds" disabled={breedLocked} onChange={(e) => set("breed", e.target.value)} placeholder="Thoroughbred" />
            {papersLocked && <small>Registry papers on file</small>}
            <datalist id="cm-breeds">
              {["Thoroughbred", "Quarter Horse", "Standardbred", "Arabian", "Appaloosa", "Paint", "Warmblood"].map((b) => <option key={b} value={b} />)}
            </datalist>
          </label>
          <label className={`cm-field${focusField === "color" || focusField === "colour" ? " is-target" : ""}`}>
            <span>Colour</span>
            <input id="horse-field-color" value={f.color} maxLength={40} onChange={(e) => set("color", e.target.value)} placeholder="Bay" />
          </label>
          <label className={`cm-field${focusField === "foaledYear" || focusField === "foaled_year" || focusField === "year" ? " is-target" : ""}`}>
            <span>Year foaled</span>
            <div className="cm-input-addon">
              <input
                id="horse-field-foaledYear"
                type="number"
                inputMode="numeric"
                min={1980}
                max={thisYear + 1}
                value={f.foaledYear ?? ""}
                disabled={locked}
                onChange={(e) => set("foaledYear", e.target.value ? Number(e.target.value) : null)}
                placeholder={String(thisYear - 3)}
              />
              {f.foaledYear && f.foaledYear <= thisYear && f.foaledYear >= 1980 && <b>{thisYear - f.foaledYear} yrs</b>}
            </div>
          </label>
        </div>
        <fieldset id="horse-field-sex" tabIndex={-1} className={`cm-field cm-ed-fieldset${focusField === "sex" ? " is-target" : ""}`} disabled={locked}>
          <span>Sex</span>
          <Chips
            name="Sex"
            value={f.sex}
            onChange={(v) => set("sex", v)}
            options={(Object.keys(SEX_LABELS) as HorseSex[]).map((s) => ({ value: s, label: s ? SEX_LABELS[s] : "Not set" }))}
          />
        </fieldset>
      </Section>

      <Section n="02" title="Status">
        <Chips
          name="Status"
          tone
          value={f.status}
          onChange={(v) => set("status", v)}
          options={(Object.keys(STATUS_LABELS) as HorseStatus[]).map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
        />
      </Section>

      <Section n="03" title="Pedigree & team" hint="Optional">
        <div className="cm-ed-grid">
          <label className={`cm-field cm-span-all${focusField === "sire" ? " is-target" : ""}`}>
            <span>Sire</span>
            <input id="horse-field-sire" value={f.sire} maxLength={80} disabled={locked} onChange={(e) => set("sire", e.target.value)} />
          </label>
          <label className={`cm-field${focusField === "dam" ? " is-target" : ""}`}>
            <span>Dam</span>
            <input id="horse-field-dam" value={f.dam} maxLength={80} disabled={locked} onChange={(e) => set("dam", e.target.value)} />
          </label>
          {(!locked || (f.damSire ?? "").trim()) && (
            <label className="cm-field">
              <span>Dam Sire</span>
              <input value={f.damSire ?? ""} maxLength={80} disabled={locked} onChange={(e) => set("damSire", e.target.value)} />
            </label>
          )}
          <label className={`cm-field${focusField === "trainer" ? " is-target" : ""}`}>
            <span>Trainer</span>
            <input id="horse-field-trainer" value={f.trainer} maxLength={80} disabled={locked} onChange={(e) => set("trainer", e.target.value)} />
          </label>
          <label className={`cm-field${focusField === "location" ? " is-target" : ""}`}>
            <span>Location</span>
            <input id="horse-field-location" value={f.location} maxLength={80} onChange={(e) => set("location", e.target.value)} placeholder="Track, farm or city" />
          </label>
          <FoalingStatePicker
            value={f.stateBred ?? ""}
            highlighted={focusField === "foalingState" || focusField === "foaling_state" || focusField === "stateBred" || focusField === "state_bred" || focusField === "state" || focusField === "foaledState"}
            onChange={(code) => set("stateBred", code)}
          />
          {f.sex === "mare" && (
            <>
              <label className={`cm-field${focusField === "inFoal" || focusField === "inFoalTo" || focusField === "in_foal_to" ? " is-target" : ""}`}>
                <span>In foal to</span>
                <input id="horse-field-inFoalTo" value={f.inFoalTo ?? ""} maxLength={80} onChange={(e) => set("inFoalTo", e.target.value)} placeholder="Covering stallion" />
              </label>
              <label className={`cm-field${focusField === "coverDate" || focusField === "cover_date" ? " is-target" : ""}`}>
                <span>Cover date</span>
                <input id="horse-field-coverDate" value={f.coverDate ?? ""} maxLength={10} inputMode="numeric" onChange={(e) => set("coverDate", e.target.value)} placeholder="YYYY-MM-DD" />
              </label>
            </>
          )}
        </div>
      </Section>

      <Section n="04" title="About" hint="Optional">
        <label className="cm-field">
          <span className="cm-sr">About this horse</span>
          <textarea
            ref={aboutRef}
            id="horse-field-description"
            className="cm-about"
            value={f.description}
            maxLength={ABOUT_MAX}
            rows={6}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Temperament, training notes, highlights…"
          />
        </label>
        <div className="cm-counter">
          <span className="cm-meter is-thin"><span style={{ width: `${(f.description.length / ABOUT_MAX) * 100}%` }} /></span>
          <span>{f.description.length.toLocaleString()} / {ABOUT_MAX.toLocaleString()}</span>
        </div>
      </Section>

      <Section n="05" title="Who can see this horse" hint={coOwner ? "Set by the lead owner" : undefined}>
        <div className="cm-vis" role="radiogroup" aria-label="Who can see this horse">
          {VISIBILITY.map((v) => (
            <label key={v.value} className={`cm-vis-opt${f.visibility === v.value ? " is-on" : ""}`}>
              <input type="radio" name="visibility" disabled={coOwner} checked={f.visibility === v.value} onChange={() => set("visibility", v.value)} />
              <span className="cm-vis-icon" aria-hidden="true">{v.icon}</span>
              <strong>{v.label}</strong>
              <small>{v.hint}</small>
            </label>
          ))}
        </div>
      </Section>

      {isNew && (
        <label className="cm-switch cm-ed-share">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span className="cm-switch-track" aria-hidden="true" />
          <span>
            <strong>Share to the Feed</strong>
            <small>Your followers see a "New horse" post.</small>
          </span>
        </label>
      )}
      {isNew && share && (
        <input className="cm-ed-note" value={shareText} maxLength={2000} onChange={(e) => setShareText(e.target.value)} placeholder="Add a note to the post (optional)" aria-label="Note for the post" />
      )}

      {error && <p className="cm-error" role="alert">{error}</p>}

      <div className="cm-sheet-foot">
        {onRemove && (
          <button type="button" className="cm-btn cm-btn-ghost cm-btn-danger-text" onClick={onRemove}>
            <Icon.Trash /> <span className="cm-hide-xs">Remove</span>
          </button>
        )}
        <span className="cm-foot-state" role="status">
          {busy ? "Saving…" : saved ? <><span className="cm-dot is-ok" /> Saved</> : sent ? <><span className="cm-dot is-warn" /> {SENT_FOR_APPROVAL}</> : dirty && !isNew ? <><span className="cm-dot is-warn" /> Unsaved changes</> : null}
        </span>
        <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || !f.name.trim() || (!isNew && !dirty)}>
          {busy ? "Saving…" : isNew ? <>Save &amp; add photos <Icon.Right /></> : coOwner && horse?.requireApproval ? "Send for approval" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

/* ============================== 02 Photos ============================== */

function PhotosPanel({ horse, onChange }: { horse: HorseDetail; onChange: (h: HorseDetail) => void }) {
  const confirm = useConfirm();
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const images = horse.images;
  const photoCount = images.filter((i) => i.kind !== "video").length;
  const videoCount = images.length - photoCount;
  const room = 12 - photoCount;
  const videoRoom = MAX_HORSE_VIDEOS - videoCount;
  const full = room <= 0 && videoRoom <= 0;

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const all = [...files];
    const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|m4v|mov|webm)$/i.test(f.name);
    const photos = all.filter((f) => !isVideo(f));
    const videos = all.filter(isVideo);
    const notes: string[] = [];
    if (photos.length > room) notes.push(`A horse can have up to 12 photos. ${Math.max(room, 0)} more can be added.`);
    if (videos.length > videoRoom) notes.push(`A horse can have up to ${MAX_HORSE_VIDEOS} videos. ${Math.max(videoRoom, 0)} more can be added.`);
    setError(notes.join(" "));
    const list = [...photos.slice(0, Math.max(room, 0)), ...videos.slice(0, Math.max(videoRoom, 0))];
    let current = horse;
    for (const file of list) {
      setUploading((n) => n + 1);
      try {
        if (isVideo(file)) {
          const r = await uploadHorseVideo(horse.id, file);
          current = { ...current, images: [...current.images, r.image] };
        } else {
          const r = await uploadHorseImage(horse.id, file);
          current = { ...current, images: [...current.images, r.image], coverImageId: r.coverImageId };
        }
        onChange(current);
      } catch (e) {
        setError(errorText(e, isVideo(file) ? "A video couldn't be uploaded." : "A photo couldn't be uploaded."));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }
  async function remove(imageId: string) {
    const kind = images.find((i) => i.id === imageId)?.kind === "video" ? "video" : "photo";
    const sure = await confirm({ title: `Remove this ${kind}?`, message: "It's deleted from this horse's profile and from posts that show it.", confirmLabel: `Remove ${kind}`, cancelLabel: "Keep", tone: "danger" });
    if (!sure) return;
    try {
      const r = await community.removeHorseImage(horse.id, imageId);
      onChange({ ...horse, images: horse.images.filter((i) => i.id !== imageId), coverImageId: r.coverImageId });
    } catch (e) {
      setError(errorText(e, "The photo couldn't be removed."));
    }
  }
  async function cover(imageId: string) {
    try {
      await community.setCover(horse.id, imageId);
      onChange({ ...horse, coverImageId: imageId });
    } catch (e) {
      setError(errorText(e, "The cover photo couldn't be changed."));
    }
  }
  async function move(index: number, dir: -1 | 1) {
    const next = [...images];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const ordered = next.map((img, position) => ({ ...img, position }));
    onChange({ ...horse, images: ordered });
    try {
      await community.orderHorseImages(horse.id, ordered.map((i) => i.id));
    } catch (e) {
      setError(errorText(e, "The new order couldn't be saved."));
      onChange(horse);
    }
  }

  return (
    <div className="cm-ed-panel">
      <button
        type="button"
        className={`cm-dropzone${dragging ? " is-drag" : ""}${full ? " is-full" : ""}`}
        disabled={full}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!full) void add(e.dataTransfer.files);
        }}
      >
        <span className="cm-dropzone-icon" aria-hidden="true"><Icon.Photo /></span>
        <strong>{full ? "Photo and video limit reached" : dragging ? "Drop to upload" : "Drop photos or videos here, or tap to choose"}</strong>
        <small>Photos: JPG, PNG, WebP or GIF, resized automatically · Videos: MP4, MOV or WebM, up to 3 minutes</small>
      </button>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,.mov,.m4v" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      {error && <p className="cm-error" role="alert">{error}</p>}

      {images.length > 0 || uploading > 0 ? (
        <ul className="cm-ed-photos">
          {images.map((img, i) => {
            const isCover = horse.coverImageId === img.id;
            const video = img.kind === "video";
            const picture = horseMediaPicture(img);
            return (
              <li key={img.id} className={`${isCover ? "is-cover" : ""}${video ? " is-video" : ""}`.trim() || undefined}>
                {picture ? (
                  <img src={picture} alt={`${horse.name} ${video ? "video" : "photo"} ${i + 1}`} loading="lazy" />
                ) : (
                  <span className="cm-ed-video-blank" aria-label={`${horse.name} video ${i + 1}`} />
                )}
                <span className="cm-ed-photo-n">{String(i + 1).padStart(2, "0")}</span>
                {isCover && <span className="cm-cover-tag">Cover</span>}
                {video && (
                  <span className="cm-ed-video-tag">
                    <Icon.Play /> Video{img.durationSeconds ? ` · ${Math.floor(img.durationSeconds / 60)}:${String(img.durationSeconds % 60).padStart(2, "0")}` : ""}
                  </span>
                )}
                <div className="cm-ed-photo-tools">
                  <button type="button" className="cm-icon-btn" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><Icon.Left /></button>
                  <button type="button" className="cm-icon-btn" aria-label="Move later" disabled={i === images.length - 1} onClick={() => move(i, 1)}><Icon.Right /></button>
                  <span className="cm-grow" />
                  {!isCover && !video && <button type="button" className="cm-mini" onClick={() => cover(img.id)}>Set cover</button>}
                  <button type="button" className="cm-icon-btn cm-danger" aria-label={video ? "Remove video" : "Remove photo"} onClick={() => remove(img.id)}><Icon.Trash /></button>
                </div>
              </li>
            );
          })}
          {Array.from({ length: uploading }, (_, i) => (
            <li key={`up-${i}`} className="is-uploading" aria-label="Uploading">
              <span className="cm-spinner" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="cm-ed-empty">No photos or videos yet. The first photo you add becomes the cover.</p>
      )}

      <div className="cm-sheet-foot">
        <span className="cm-foot-meter">
          <span className="cm-meter is-thin"><span style={{ width: `${(photoCount / 12) * 100}%` }} /></span>
          <span className="cm-mono">{photoCount} / 12 photos · {videoCount} / {MAX_HORSE_VIDEOS} videos</span>
        </span>
        <button type="button" className="cm-btn cm-btn-primary" disabled={full} onClick={() => fileRef.current?.click()}>
          <Icon.Plus /> Add photos or videos
        </button>
      </div>
    </div>
  );
}

/* ============================== 03 Race records ============================== */

const blankRecord = (): RecordInput => ({
  raceDate: zoneDateInput(),
  track: "",
  raceName: "",
  distance: "",
  surface: "",
  finish: null,
  fieldSize: null,
  earnings: "",
  notes: "",
});
const recordToInput = (r: RaceRecord): RecordInput => ({
  raceDate: r.raceDate,
  track: r.track,
  raceName: r.raceName,
  distance: r.distance,
  surface: r.surface,
  finish: r.finish,
  fieldSize: r.fieldSize,
  earnings: r.earningsCents ? String(r.earningsCents / 100) : "",
  notes: r.notes,
});

function RecordsPanel({ horse, onChange }: { horse: HorseDetail; onChange: (h: HorseDetail) => void }) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<RaceRecord | "new" | null>(horse.records.length ? null : "new");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const approval = horse.role === "coowner" && !!horse.requireApproval;
  const withStats = (records: RaceRecord[], stats: HorseStats | null) =>
    onChange({ ...horse, records: [...records].sort((a, b) => b.raceDate.localeCompare(a.raceDate)), stats: stats ?? horse.stats });

  async function remove(r: RaceRecord) {
    const sure = await confirm({
      title: "Remove this race record?",
      message: `${r.track} on ${r.raceDate}. ${approval ? "The other owners are asked to accept this first." : "Totals are recalculated."}`,
      confirmLabel: approval ? "Ask to remove" : "Remove record",
      cancelLabel: "Keep",
      tone: "danger",
    });
    if (!sure) return;
    setNotice("");
    try {
      const res = await community.removeRecord(r.id);
      if ("pending" in res) {
        setNotice(SENT_FOR_APPROVAL);
        onChange({ ...horse, pendingChanges: (horse.pendingChanges ?? 0) + 1 });
        return;
      }
      withStats(horse.records.filter((x) => x.id !== r.id), res.stats);
    } catch (e) {
      setError(errorText(e, "The record couldn't be removed."));
    }
  }

  const s = horse.stats;
  const careerOn = horseCareerSummaryOn();
  const labels = honestStatLabels(careerView(horse, careerOn));
  const figures = careerView(horse, careerOn).figures;
  return (
    <div className="cm-ed-panel">
      <dl className="cm-ed-stats">
        <div><dt>Starts</dt><dd>{careerOn ? labels.starts : s.starts}</dd></div>
        <div><dt>1st</dt><dd className="is-gold">{careerOn ? (figures.wins ?? "—") : s.wins}</dd></div>
        <div><dt>2nd</dt><dd>{careerOn ? (figures.seconds ?? "—") : s.places}</dd></div>
        <div><dt>3rd</dt><dd>{careerOn ? (figures.thirds ?? "—") : s.shows}</dd></div>
        <div className="is-wide"><dt>Earnings</dt><dd className="is-money">{careerOn ? labels.earnings : money(s.earningsCents)}</dd></div>
      </dl>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {notice && <p className="cm-muted cm-ed-locked" role="status">{notice}</p>}

      {editing ? (
        <RecordForm
          horseId={horse.id}
          record={editing === "new" ? null : editing}
          approval={approval}
          canCancel={editing !== "new" || horse.records.length > 0}
          onCancel={() => setEditing(null)}
          onPending={() => {
            setNotice(SENT_FOR_APPROVAL);
            setEditing(null);
            onChange({ ...horse, pendingChanges: (horse.pendingChanges ?? 0) + 1 });
          }}
          onSaved={(record, stats, isNew) => {
            withStats(isNew ? [record, ...horse.records] : horse.records.map((x) => (x.id === record.id ? record : x)), stats);
            setEditing(null);
          }}
        />
      ) : (
        <>
          <ol className="cm-ed-races">
            {horse.records.map((r) => (
              <li key={r.id}>
                <span className={`cm-pos${r.finish === 1 ? " is-win" : r.finish && r.finish <= 3 ? " is-place" : ""}`}>{r.finish ? ordinal(r.finish) : "—"}</span>
                <span className="cm-ed-race-date">
                  <b>{fmtDay(r.raceDate, { day: "2-digit" })}</b>
                  <small>{fmtDay(r.raceDate, { month: "short", year: "2-digit" })}</small>
                </span>
                <span className="cm-record-text">
                  <strong>{r.raceName || r.track}</strong>
                  {r.fromRaceData && <em className="cm-race-data-tag">Race data</em>}
                  <small>{[r.raceName ? r.track : "", usDistance(r.distance), r.surface ? SURFACE_LABELS[r.surface] : "", r.fieldSize ? `${r.fieldSize} ran` : ""].filter(Boolean).join(" · ")}</small>
                </span>
                <span className="cm-record-money">{r.earningsCents ? money(r.earningsCents) : ""}</span>
                <span className="cm-ed-race-tools">
                  <button type="button" className="cm-icon-btn" aria-label={`Edit ${r.raceName || r.track}`} onClick={() => setEditing(r)}><Icon.Edit /></button>
                  {!(r.fromRaceData && horse.raceData) && (
                    <button type="button" className="cm-icon-btn cm-danger" aria-label={`Remove ${r.raceName || r.track}`} onClick={() => remove(r)}><Icon.Trash /></button>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <div className="cm-sheet-foot">
            <span className="cm-foot-state cm-mono">{horse.records.length} race{horse.records.length === 1 ? "" : "s"} recorded</span>
            <button type="button" className="cm-btn cm-btn-primary" onClick={() => setEditing("new")}><Icon.Plus /> Add a race</button>
          </div>
        </>
      )}
    </div>
  );
}

function RecordForm({
  horseId,
  record,
  approval,
  canCancel,
  onCancel,
  onSaved,
  onPending,
}: {
  horseId: string;
  record: RaceRecord | null;
  /** A co-owner's change that the other owners accept first. */
  approval: boolean;
  canCancel: boolean;
  onCancel: () => void;
  onSaved: (record: RaceRecord, stats: HorseStats | null, isNew: boolean) => void;
  onPending: () => void;
}) {
  const [f, setF] = useState<RecordInput>(record ? recordToInput(record) : blankRecord());
  const [share, setShare] = useState(!record);
  const [shareText, setShareText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof RecordInput>(k: K, v: RecordInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const int = (v: string) => (v ? Number(v) : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (record) {
        const r = await community.updateRecord(record.id, f);
        if ("pending" in r) onPending();
        else onSaved(r.record, r.stats, false);
      } else {
        const r = await community.addRecord(horseId, { ...f, share, shareText });
        if ("pending" in r) onPending();
        else onSaved(r.record, r.stats, true);
      }
    } catch (err) {
      setError(errorText(err, "The race couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="cm-ed-form" onSubmit={submit} noValidate>
      <Section n={record ? "✎" : "+"} title={record ? "Edit race" : "New race"}>
        {record?.fromRaceData && (
          <p className="cm-muted" role="note">This race comes from race data: while the horse is linked, only earnings and notes change.</p>
        )}
        <div className="cm-ed-grid">
          <label className="cm-field">
            <span>Date <em>*</em></span>
            <input type="date" required value={f.raceDate} max={zoneDateInput(Date.now() + 365 * 864e5)} onChange={(e) => set("raceDate", e.target.value)} />
          </label>
          <label className="cm-field">
            <span>Track <em>*</em></span>
            <input required maxLength={80} value={f.track} onChange={(e) => set("track", e.target.value)} placeholder="Santa Anita" />
          </label>
          <label className="cm-field cm-span-all">
            <span>Race name</span>
            <input maxLength={120} value={f.raceName} onChange={(e) => set("raceName", e.target.value)} placeholder="Golden Hour Stakes (G3)" />
          </label>
          <label className="cm-field">
            <span>Distance</span>
            <input maxLength={40} value={f.distance} onChange={(e) => set("distance", e.target.value)} placeholder="1 1/16 mi" />
          </label>
          <div className="cm-field">
            <span>Surface</span>
            <Chips
              name="Surface"
              value={f.surface}
              onChange={(v) => set("surface", v)}
              options={(Object.keys(SURFACE_LABELS) as Surface[]).filter(Boolean).map((s) => ({ value: s, label: SURFACE_LABELS[s] }))}
            />
          </div>
        </div>
      </Section>
      <Section n="#" title="Result">
        <div className="cm-ed-result">
          <label className="cm-field">
            <span>Finished</span>
            <input type="number" min={1} max={30} inputMode="numeric" value={f.finish ?? ""} onChange={(e) => set("finish", int(e.target.value))} placeholder="1" aria-label="Finishing position" />
          </label>
          <span className="cm-ed-of" aria-hidden="true">of</span>
          <label className="cm-field">
            <span>Runners</span>
            <input type="number" min={1} max={30} inputMode="numeric" value={f.fieldSize ?? ""} onChange={(e) => set("fieldSize", int(e.target.value))} placeholder="8" aria-label="Number of runners" />
          </label>
          <label className="cm-field cm-ed-money">
            <span>Earnings</span>
            <div className="cm-input-addon is-prefix">
              <b>$</b>
              <input inputMode="decimal" value={f.earnings} onChange={(e) => set("earnings", e.target.value)} placeholder="0" aria-label="Earnings in US dollars" />
            </div>
          </label>
        </div>
        <label className="cm-field">
          <span>Notes</span>
          <input maxLength={500} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Trip notes, jockey, conditions…" />
        </label>
      </Section>
      {!record && (
        <label className="cm-switch cm-ed-share">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span className="cm-switch-track" aria-hidden="true" />
          <span>
            <strong>Share this result to the Feed</strong>
            <small>{f.finish === 1 ? "It's posted as a Winner." : "Followers see it as a race result."}</small>
          </span>
        </label>
      )}
      {!record && share && (
        <input className="cm-ed-note" value={shareText} maxLength={2000} onChange={(e) => setShareText(e.target.value)} placeholder="Add a note to the post (optional)" aria-label="Note for the post" />
      )}
      {error && <p className="cm-error" role="alert">{error}</p>}
      <div className="cm-sheet-foot">
        {canCancel && <button type="button" className="cm-btn cm-btn-ghost" onClick={onCancel}>Cancel</button>}
        <span className="cm-grow" />
        <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || !f.track.trim() || !f.raceDate}>
          {busy ? "Saving…" : approval ? "Send for approval" : record ? "Save race" : "Add race"}
        </button>
      </div>
    </form>
  );
}