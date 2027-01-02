import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import { OWNERSHIP_DISCLAIMER } from "../care/api";
import Modal from "../components/Modal";
import { community, errorText, type HorseDetail } from "../components/community/api";
import { papers, paperFileUrl, type HorsePaper } from "../components/community/papers";
import { useFeatures } from "../features/flags";
import { clearEmptyDrafts, clearJcProgress, isJockeyClub, jcProgressKey, loadDraft, needsIdentity, nextFiling } from "./filingWizardUtils";
import {
  VAULT_TYPES,
  documentCenterApi,
  feeLine,
  isBreedRequired,
  progressLine,
  sendChannels,
  titleCase,
  type FilingMethod,
  type FilingStatus,
  type PrefillValues,
  type RegistryForm,
  type RegistryGroup,
  type VaultFile,
  type VaultType,
} from "./documentCenterApi";
import RegistrationPhotos, { RegistrationPhotoReuse } from "./RegistrationPhotos";
import { useRegistrationPhotos } from "./registrationPhotoStore";
import "../care/care.css";
import "./document-center.css";

const PdfPreview = lazy(() => import("./PdfPreview"));
const FilingWizard = lazy(() => import("./FilingWizard"));
const JockeyClubMessages = lazy(() => import("./FilingWizard").then((mod) => ({ default: mod.JockeyClubMessages })));

/** Registry forms for this horse's breed, plus a private file vault. Hidden when the feature flag is off. */
export default function DocumentCenter({ horse, onBreed, onCount }: { horse: HorseDetail; onBreed: (breed: string) => void; onCount?: (count: number) => void }) {
  const [groups, setGroups] = useState<RegistryGroup[] | null>(null);
  const [registry, setRegistry] = useState("");
  const [needBreed, setNeedBreed] = useState(false);
  const [error, setError] = useState("");
  const [vaultError, setVaultError] = useState("");
  const [open, setOpen] = useState<RegistryForm | null>(null);
  const [vault, setVault] = useState<VaultFile[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [wizard, setWizard] = useState<RegistryForm | null>(null);
  const [discardedNote, setDiscardedNote] = useState("");
  const [returned, setReturned] = useState<HorsePaper[]>([]);
  const [jcTick, setJcTick] = useState(0);
  const [params, setParams] = useSearchParams();
  const autoOpened = useRef(false);
  const flags = useFeatures();

  function load() {
    let live = true;
    setError("");
    setVaultError("");
    setHidden(false);
    documentCenterApi
      .list(horse.id)
      .then((body) => {
        if (!live) return;
        setNeedBreed(false);
        setRegistry(typeof body?.registry === "string" ? body.registry : "");
        setGroups(Array.isArray(body?.groups) ? body.groups.filter((group) => group && typeof group === "object") : []);
      })
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 404) {
          setHidden(true);
          return;
        }
        if (isBreedRequired(err)) {
          setNeedBreed(true);
          setGroups([]);
          return;
        }
        setError(errorText(err, "Registry documents aren't available right now."));
      });
    documentCenterApi
      .vault(horse.id)
      .then((body) => live && setVault(body.documents ?? []))
      .catch((err) => {
        if (!live) return;
        setVault([]);
        setVaultError(errorText(err, "Horse documents aren't available right now."));
      });
    papers
      .list(horse.id)
      .then((body) => live && setReturned((body.papers ?? []).filter((paper) => paper.kind === "registration")))
      .catch(() => live && setReturned([]));
    return () => {
      live = false;
    };
  }

  useEffect(() => {
    clearEmptyDrafts(horse.id);
    return load();
  }, [horse.id, horse.breed]);

  useEffect(() => {
    if (!onCount || !groups || vault === null) return;
    const forms = groups.reduce((sum, group) => sum + (Array.isArray(group.documents) ? group.documents.length : 0), 0);
    onCount(forms + vault.length);
  }, [groups, vault, onCount]);

  useEffect(() => {
    if (autoOpened.current || !groups || params.get("file") !== "next") return;
    const list = groups.flatMap((group) => group.documents.map((doc) => ({ ...doc, category: group.category })));
    const next = nextFiling(list, horse);
    if (!next) return;
    autoOpened.current = true;
    setWizard(next);
    const copy = new URLSearchParams(params);
    copy.delete("file");
    setParams(copy, { replace: true });
  }, [groups, horse, params, setParams]);

  if (hidden) return null;

  return (
    <section className="cm-card gx-glass dc" aria-labelledby="dc-title">
      <RegistrationPhotos horseId={horse.id} />
      <div>
        <p className="care-kicker">Documents</p>
        <h2 id="dc-title">{registry === "AQHA" ? "AQHA forms" : registry === "JC" || registry === "Jockey Club" ? "Jockey Club forms" : "Registry forms"}</h2>
      </div>
      {discardedNote && <p className="care-note" role="status">{discardedNote}</p>}
      {error && (
        <p className="cm-error" role="alert">
          {error}{" "}
          <button type="button" className="cm-btn" onClick={() => load()}>Try again</button>
        </p>
      )}
      {needBreed && <BreedChoice horse={horse} onSaved={onBreed} />}
      {!needBreed && open && (
        <FormDetail
          horse={horse}
          registry={registry}
          doc={open}
          onBack={() => setOpen(null)}
          onFiling={(filing) => setOpen({ ...open, filing })}
        />
      )}
      {!needBreed && !open && groups === null && !error && (
        <ul className="reg-skel" aria-busy="true" aria-label="Loading forms">
          {Array.from({ length: 4 }, (_, index) => <li key={index} />)}
        </ul>
      )}
      {!needBreed && !open && groups && groups.length === 0 && !error && (
        <p className="care-note">No registry forms for this horse.</p>
      )}
      {!needBreed && !open && groups && groups.length > 0 && flags.filingWizard && (
        <>
          <JcProgress horseId={horse.id} tick={jcTick} forms={groups.flatMap((group) => (Array.isArray(group.documents) ? group.documents : []).map((doc) => ({ ...doc, category: group.category })))} onConfirm={(doc) => {
            clearJcProgress(horse.id, doc.key);
            setJcTick((value) => value + 1);
            void documentCenterApi.setStatus(horse.id, doc.key, { status: "submitted", method: "online" }).then(() => load());
          }} />
          <FileNext horse={horse} registry={registry} forms={groups.flatMap((group) => (Array.isArray(group.documents) ? group.documents : []).map((doc) => ({ ...doc, category: group.category })))} onStart={setWizard} />
        </>
      )}
      {!needBreed && !open && groups && groups.length > 0 && (
        <div className="dc-groups">
          {groups.map((group) => (
            <section key={group.category} aria-label={group.category}>
              <h3>{titleCase(group.category)}</h3>
              <ul className="dc-forms">
                {(Array.isArray(group.documents) ? group.documents : []).map((doc) => {
                  const total = doc.prefill?.total ?? 0;
                  const filled = doc.prefill?.filled ?? 0;
                  const width = total ? Math.round((filled / total) * 100) : 0;
                  const form = { ...doc, category: group.category };
                  return (
                    <li key={doc.key}>
                      <button type="button" className="dc-form" onClick={() => { setDiscardedNote(""); flags.filingWizard ? setWizard(form) : setOpen(form); }}>
                        <span className="dc-form-icon" aria-hidden="true">
                          <DocIcon />
                        </span>
                        <span className="dc-form-copy">
                          <span className="dc-chip">{registry === "JC" || /jockey/i.test(registry) ? "Jockey Club" : "AQHA"}</span>
                          <strong>{titleCase(doc.title)}</strong>
                          {/transfer/i.test(`${doc.key} ${doc.title}`) && <small>Registry filing. This is not the Stayblz ownership transfer.</small>}
                          <small>{progressLine(doc) || "Nothing filled from Stayblz yet"}</small>
                          <span className="dc-meter" aria-hidden="true"><span style={{ width: `${width}%` }} /></span>
                          <small>{feeLine(doc)}</small>
                          {doc.filing?.papersReceivedAt && <small>Papers received</small>}
                          {doc.filing?.status === "accepted" && !doc.filing?.papersReceivedAt && <small>Filing accepted</small>}
                        </span>
                      </button>
                      {/transfer/i.test(`${doc.key} ${doc.title}`) && (
                        <Link className="cm-btn cm-btn-sm" to={`/account/horses/${horse.id}/care?panel=transfer`}>Stayblz Care · Transfer</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {flags.filingWizard && isJockeyClub(registry) && (
        <Suspense fallback={null}>
          <JockeyClubMessages horse={horse} />
        </Suspense>
      )}
      {!needBreed && !open && groups && groups.length > 0 && (
        <ReturnedPapersPanel
          horseId={horse.id}
          forms={groups.flatMap((group) => (Array.isArray(group.documents) ? group.documents : []))}
          papers={returned}
          onChange={() => {
            papers.list(horse.id).then((body) => setReturned((body.papers ?? []).filter((paper) => paper.kind === "registration"))).catch(() => undefined);
            load();
          }}
        />
      )}
      {vaultError && (
        <p className="cm-error" role="alert">
          {vaultError}{" "}
          <button type="button" className="cm-btn" onClick={() => load()}>Try again</button>
        </p>
      )}
      <Vault horseId={horse.id} files={vault} onChange={setVault} />
      <p className="care-note">{horse.disclaimer || OWNERSHIP_DISCLAIMER}</p>
      {wizard && (
        <Suspense fallback={<p role="status">Opening the filing…</p>}>
          <FilingWizard horse={horse} doc={wizard} registry={registry} onClose={() => setWizard(null)} onSubmitted={() => load()} onDiscarded={() => {
            clearJcProgress(horse.id, wizard.key);
            setJcTick((value) => value + 1);
            setDiscardedNote("Draft discarded.");
            setWizard(null);
          }} onJcOpened={() => {
            localStorage.setItem(jcProgressKey(horse.id, wizard.key), "1");
            setWizard(null);
            setJcTick((value) => value + 1);
          }} />
        </Suspense>
      )}
    </section>
  );
}

function FileNext({
  horse,
  registry,
  forms,
  onStart,
}: {
  horse: HorseDetail;
  registry: string;
  forms: RegistryForm[];
  onStart: (doc: RegistryForm) => void;
}) {
  const next = nextFiling(forms, horse);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setSlot(document.getElementById("file-next-slot")); }, [horse.id, next?.key]);
  if (!next) return null;
  const resume = !!loadDraft(horse.id, next.key);
  const jc = isJockeyClub(registry);
  const kind = /transfer/i.test(`${next.key} ${next.title}`)
    ? "Transfer"
    : needsIdentity(next)
      ? (jc ? "Jockey Club registration" : "AQHA registration")
      : titleCase(next.title);
  const control = (
    <div className="fw-next">
      <button type="button" className="cm-btn cm-btn-primary" onClick={() => onStart(next)}>
        <span>{resume ? "Continue filing" : "File next"}</span>
        <small>{kind}</small>
      </button>
      <a href="#horse-documents">Other forms</a>
    </div>
  );
  return slot ? createPortal(control, slot) : control;
}

function JcProgress({
  horseId,
  forms,
  tick,
  onConfirm,
}: {
  horseId: string;
  forms: RegistryForm[];
  tick: number;
  onConfirm: (doc: RegistryForm) => void;
}) {
  const pending = forms.filter((doc) => localStorage.getItem(jcProgressKey(horseId, doc.key)) === "1" && doc.filing?.status !== "submitted" && doc.filing?.status !== "accepted");
  if (!pending.length || tick < 0) return null;
  return (
    <div className="fw-jc-alert gx-glass">
      {pending.map((doc) => (
        <div key={doc.key}>
          <p className="care-kicker">In progress at the Jockey Club</p>
          <strong>{titleCase(doc.title)}</strong>
          <p className="care-note">Stayblz does not show this form as verified.</p>
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => onConfirm(doc)}>I submitted it</button>
        </div>
      ))}
    </div>
  );
}

function BreedChoice({ horse, onSaved }: { horse: HorseDetail; onSaved: (breed: string) => void }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function save(breed: string) {
    setBusy(breed);
    setError("");
    try {
      const saved = await community.updateHorse(horse.id, {
        name: horse.name,
        breed,
        sex: horse.sex,
        foaledYear: horse.foaledYear,
        color: horse.color,
        sire: horse.sire,
        dam: horse.dam,
        status: horse.status,
        trainer: horse.trainer,
        location: horse.location,
        description: horse.description,
        visibility: horse.visibility ?? "members",
      });
      onSaved(saved.horse.breed || breed);
    } catch (err) {
      setError(errorText(err, "The breed could not be saved."));
    } finally {
      setBusy("");
    }
  }
  return (
    <div>
      <p className="care-note">Set this horse to Quarter Horse or Thoroughbred. AQHA and The Jockey Club are never mixed.</p>
      <div className="cm-seg" role="group" aria-label="Breed">
        {["Quarter Horse", "Thoroughbred", "Other"].map((breed) => (
          <button key={breed} type="button" aria-pressed={horse.breed === breed} disabled={!!busy} onClick={() => void save(breed)}>
            {busy === breed ? "Saving…" : breed}
          </button>
        ))}
      </div>
      {error && <p className="cm-error" role="alert">{error}</p>}
    </div>
  );
}

function previewRows(doc: RegistryForm, horse: HorseDetail, values: PrefillValues | null, markings: string) {
  const missing = new Set((doc.prefill?.missing ?? []).map((label) => label.toLowerCase()));
  const rows: { label: string; value: string; empty: boolean }[] = [];
  const seen = new Set<string>();
  const add = (label: string, value: string) => {
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const empty = missing.has(key) || !value.trim();
    rows.push({ label, value: empty ? "You fill this in" : value, empty });
  };
  for (const row of values?.values ?? []) add(row.label, row.value);
  add("Horse", horse.name);
  add("Breed", horse.breed);
  add("Color", horse.color);
  add("Sire", horse.sire);
  add("Dam", horse.dam);
  add("Registration number", horse.registrationNumber ?? "");
  add("Foaled", horse.foaledYear ? String(horse.foaledYear) : "");
  add("Markings", markings);
  for (const label of doc.prefill?.missing ?? []) add(label, "");
  return rows;
}

function FormDetail({
  horse,
  registry,
  doc,
  onBack,
  onFiling,
}: {
  horse: HorseDetail;
  registry: string;
  doc: RegistryForm;
  onBack: () => void;
  onFiling: (filing: RegistryForm["filing"]) => void;
}) {
  const aqha = /aqha|quarter/i.test(registry);
  const registrationForm = /registration/i.test(`${doc.key} ${doc.title}`);
  const photos = useRegistrationPhotos(horse.id);
  const markings = photos.confirmed ? photos.draft.trim() : "";
  const [values, setValues] = useState<PrefillValues | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = doc.filing?.status ?? "draft";
  const [sheet, setSheet] = useState(false);
  const [preview, setPreview] = useState<Uint8Array | null>(null);

  useEffect(() => {
    if (aqha) return;
    let live = true;
    setBusy(true);
    documentCenterApi
      .prefill(horse.id, doc.key)
      .then(async (res) => {
        const type = res.headers.get("content-type") || "";
        if (!type.includes("json")) return;
        const body = (await res.json()) as PrefillValues;
        if (live && body.mode === "values") setValues(body);
      })
      .catch((err) => live && setError(errorText(err, "The form values could not be loaded.")))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [aqha, horse.id, doc.key]);

  async function openPreview() {
    setBusy(true);
    setError("");
    try {
      const res = await documentCenterApi.prefill(horse.id, doc.key);
      const type = res.headers.get("content-type") || "";
      if (type.includes("pdf")) {
        setPreview(new Uint8Array(await res.arrayBuffer()));
        return;
      }
      const body = (await res.json()) as PrefillValues;
      if (body.mode === "values") setValues(body);
    } catch (err) {
      setError(errorText(err, "The prefilled form could not be opened."));
    } finally {
      setBusy(false);
    }
  }

  async function downloadCopy(bytes: Uint8Array) {
    const copy = new Uint8Array(bytes);
    const blob = new Blob([copy.buffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.title}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
    if (status === "draft") await mark("downloaded");
  }

  async function mark(next: FilingStatus, extra?: { method?: FilingMethod; submittedOn?: string; trackingNumber?: string }) {
    setBusy(true);
    setError("");
    try {
      const saved = await documentCenterApi.setStatus(horse.id, doc.key, { status: next, ...extra });
      onFiling(saved.filing);
      setSheet(false);
    } catch (err) {
      setError(errorText(err, "The status could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dc-detail">
      <button type="button" className="cm-btn cm-btn-sm" onClick={onBack}>All forms</button>
      <h3>{titleCase(doc.title)}</h3>
      <p className="care-note">{progressLine(doc) || "Nothing filled from Stayblz yet"}</p>
      {registrationForm && <RegistrationPhotoReuse horseId={horse.id} />}
      <ValuePreview rows={previewRows(doc, horse, values, markings)} />
      <p>{doc.whoSigns || "See the form for who signs."} {doc.notarizationRequired ? "Notarization is required." : "Notarization is not required."}</p>
      <p>{feeLine(doc)}</p>
      {doc.rush?.label && <p className="care-note">{doc.rush.label}. Stayblz leaves the rush box unchecked.</p>}
      {aqha ? (
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void openPreview()}>
          {busy ? "Preparing…" : "Download prefilled PDF"}
        </button>
      ) : (
        <ValuesPanel values={values} busy={busy} />
      )}
      {values && aqha && <ValuesPanel values={values} busy={false} />}
      <SendChoice horseName={horse.name} doc={doc} />
      <StatusTracker status={status} filing={doc.filing} />
      <button type="button" className="cm-btn" onClick={() => setSheet(true)}>Update status</button>
      {sheet && <StatusSheet doc={doc} busy={busy} onClose={() => setSheet(false)} onSave={(next, extra) => void mark(next, extra)} />}
      <p className="care-note">This tracker is your record. Stayblz does not show the registry as having verified the form.</p>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {preview && (
        <Suspense fallback={<p role="status">Opening the form…</p>}>
          <PdfPreview title={titleCase(doc.title)} bytes={preview} onClose={() => setPreview(null)} onDownload={downloadCopy} />
        </Suspense>
      )}
    </div>
  );
}

function ValuePreview({ rows }: { rows: { label: string; value: string; empty: boolean }[] }) {
  if (!rows.length) return null;
  return (
    <div className="dc-values">
      <h4>What goes on the form</h4>
      <ul>
        {rows.map((row) => (
          <li key={row.label}>
            <span>
              <small>{row.label}</small>
              <strong className={row.empty ? "is-empty" : undefined}>{row.value}</strong>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ValuesPanel({ values, busy }: { values: PrefillValues | null; busy: boolean }) {
  const [copied, setCopied] = useState("");
  if (busy && !values) return <p role="status">Loading the values Stayblz can fill…</p>;
  if (!values) return null;
  return (
    <div className="dc-values">
      <h4>Copy onto the official form</h4>
      <ul>
        {values.values.map((row) => (
          <li key={row.label}>
            <span>
              <small>{row.label}</small>
              <strong>{row.value}</strong>
            </span>
            <button
              type="button"
              className="cm-btn cm-btn-sm"
              onClick={() => {
                void navigator.clipboard.writeText(row.value).then(() => setCopied(row.label));
              }}
            >
              {copied === row.label ? "Copied" : "Copy"}
            </button>
          </li>
        ))}
      </ul>
      {(values.missing ?? []).length > 0 && <p className="care-note">Still needed: {values.missing!.join(", ")}.</p>}
      {values.officialUrl && (
        <a className="cm-btn cm-btn-primary" href={values.officialUrl} target="_blank" rel="noreferrer">Open on Jockey Club</a>
      )}
    </div>
  );
}

export function SendChoice({ horseName, doc }: { horseName: string; doc: RegistryForm }) {
  const channels = sendChannels(doc);
  const [picked, setPicked] = useState<"" | "email" | "mail">("");
  if (!channels.length) return null;
  const mailOnly = channels.length === 1 && channels[0].type === "mail";
  const chosen = mailOnly ? channels[0] : channels.find((item) => item.type === picked);
  return (
    <div className="dc-send">
      <h4>Where to send it</h4>
      {!mailOnly && (
        <div className="dc-send-cards" role="group" aria-label="Where to send it">
          {channels.map((item) => {
            const on = picked === item.type;
            const label = item.type === "email" ? "Email" : "Mail";
            return (
              <button key={item.type} type="button" className={`dc-send-card${on ? " is-on" : ""}`} aria-label={label} aria-pressed={on} onClick={() => setPicked(item.type === "email" ? "email" : "mail")}>
                <span className="dc-radio" aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{item.type === "email" ? "Send the signed PDF" : "Send the paper form"}</small>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {chosen && <Destination horseName={horseName} channel={chosen} note={mailOnly ? (channels[0].notes || "The original certificate must be mailed.") : undefined} />}
      {doc.submission?.mailUsps && <p className="care-note">USPS: {doc.submission.mailUsps}</p>}
      {doc.submission?.mailOvernight && <p className="care-note">Overnight / UPS / FedEx: {doc.submission.mailOvernight}</p>}
      {doc.originalCertificateRequired && <p className="fw-heads-up">{doc.originalCertificateHint || "Mail the original Certificate of Registration to AQHA."}</p>}
    </div>
  );
}

function ReturnedPapersPanel({
  horseId,
  forms,
  papers: listed,
  onChange,
}: {
  horseId: string;
  forms: RegistryForm[];
  papers: HorsePaper[];
  onChange: () => void;
}) {
  const waiting = forms.filter((doc) => doc.filing?.status === "submitted" || doc.filing?.status === "accepted" || !!doc.filing?.emailedAt);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function upload(doc: RegistryForm, file: File) {
    setBusy(doc.key);
    setError("");
    try {
      await documentCenterApi.uploadPapers(horseId, doc.key, file);
      onChange();
    } catch (err) {
      setError(errorText(err, "The papers could not be uploaded."));
    } finally {
      setBusy("");
    }
  }
  if (!listed.length && !waiting.length) return null;
  return (
    <section className="dc-returned" aria-labelledby="dc-returned-title">
      <h3 id="dc-returned-title">Returned papers</h3>
      {listed.length > 0 ? (
        <ul className="dc-files">
          {listed.map((paper) => (
            <li key={paper.id}>
              <span>
                <strong>{paper.label || "Registration papers"}</strong>
                <small>{paper.file?.name || "Saved on this horse"}</small>
              </span>
              {paper.file && <a className="cm-btn cm-btn-sm" href={paperFileUrl(horseId, paper.id, true)} download={paper.file.name}>Download</a>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="care-note">Processed papers show here when AQHA returns them.</p>
      )}
      {waiting.map((doc) => (
        <label key={doc.key} className="cm-btn">
          {busy === doc.key ? "Uploading…" : `Upload or snap returned papers for ${titleCase(doc.title)}`}
          <input
            className="dc-file"
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            aria-label={`Upload or snap returned papers for ${titleCase(doc.title)}`}
            disabled={!!busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(doc, file);
              event.target.value = "";
            }}
          />
        </label>
      ))}
      {error && <p className="cm-error" role="alert">{error}</p>}
    </section>
  );
}

function Destination({ horseName, channel, note }: { horseName: string; channel: { type: string; to?: string | null; address?: string | null; mailto?: string | null; notes?: string | null }; note?: string }) {
  const [copied, setCopied] = useState(false);
  const text = channel.type === "email" ? channel.to || "" : channel.address || "";
  return (
    <div className="dc-email">
      {text && <p><strong>{text}</strong></p>}
      <div className="dc-email-actions">
        {text && (
          <button type="button" className="cm-btn cm-btn-sm" onClick={() => { void navigator.clipboard.writeText(text).then(() => setCopied(true)); }}>
            {copied ? "Copied" : "Copy"}
          </button>
        )}
        {channel.type === "email" && channel.mailto && <a className="cm-btn cm-btn-primary" href={channel.mailto}>Open email</a>}
      </div>
      {channel.type === "email" && (
        <p className="care-note">Attach the signed PDF for {horseName} and any photos before you send it. The email opens with the subject filled in and no message.</p>
      )}
      {channel.type === "mail" && (note || channel.notes) && <p className="care-note">{note || channel.notes}</p>}
    </div>
  );
}

export function StatusTracker({ status, filing }: { status: FilingStatus; filing: RegistryForm["filing"] }) {
  const final = status === "returned" ? "Returned" : status === "accepted" ? "Accepted" : "Accepted or returned";
  const steps = [
    { id: "draft", label: "Draft" },
    { id: "downloaded", label: "Downloaded" },
    { id: "signed_uploaded", label: "Signed and uploaded" },
    { id: "submitted", label: "Submitted" },
    { id: status === "returned" ? "returned" : "accepted", label: final },
  ];
  const order = ["draft", "downloaded", "signed_uploaded", "submitted", "accepted", "returned"];
  const at = order.indexOf(status);
  return (
    <div>
      <h4>Your filing record</h4>
      <ol className="dc-stepper">
        {steps.map((step, index) => {
          const here = step.id === status || (step.id === "accepted" && status === "accepted") || (step.id === "returned" && status === "returned");
          const done = index < Math.min(at, 4) || (status === "accepted" && index < 4) || (status === "returned" && index < 4);
          return <li key={step.label} className={here ? "is-now" : done ? "is-done" : ""}>{step.label}</li>;
        })}
      </ol>
      {(filing?.method || filing?.submittedOn || filing?.trackingNumber) && (
        <p className="care-note">
          {filing?.method === "email" ? "Sent by email" : filing?.method === "mail" ? "Sent by mail" : filing?.method ? `Sent by ${filing.method}` : "Sent"}
          {filing?.submittedOn ? ` on ${filing.submittedOn}` : ""}
          {filing?.method !== "email" && filing?.trackingNumber ? `. Tracking ${filing.trackingNumber}` : ""}.
        </p>
      )}
      {filing?.papersReceivedAt && <p className="care-note">Returned papers received.</p>}
    </div>
  );
}

export function StatusSheet({
  doc,
  busy,
  onClose,
  onSave,
}: {
  doc: RegistryForm;
  busy: boolean;
  onClose: () => void;
  onSave: (status: FilingStatus, extra?: { method?: FilingMethod; submittedOn?: string; trackingNumber?: string }) => void;
}) {
  const channels = sendChannels(doc);
  const [status, setStatus] = useState<FilingStatus>(doc.filing?.status ?? "draft");
  const [method, setMethod] = useState<FilingMethod | "">(doc.filing?.method || "");
  const [submittedOn, setSubmittedOn] = useState(doc.filing?.submittedOn || "");
  const [tracking, setTracking] = useState(doc.filing?.trackingNumber || "");
  const [needMethod, setNeedMethod] = useState(false);
  const choices: { id: FilingStatus; label: string }[] = [
    { id: "draft", label: "Draft" },
    { id: "downloaded", label: "Downloaded" },
    { id: "signed_uploaded", label: "Signed and uploaded" },
    { id: "submitted", label: "Submitted" },
    { id: "accepted", label: "Accepted" },
    { id: "returned", label: "Returned" },
  ];
  return (
    <Modal onClose={onClose} label="Update status" className="gx-layer dc-sheet">
      <h3>Update status</h3>
      <div className="cm-seg dc-status-picks" role="group" aria-label="Filing status">
        {choices.map((choice) => (
          <button key={choice.id} type="button" aria-pressed={status === choice.id} onClick={() => setStatus(choice.id)}>{choice.label}</button>
        ))}
      </div>
      {status === "submitted" && (
        <>
          <div className="cm-seg dc-send" role="group" aria-label="How you sent it">
            {channels.map((item) => (
              <button key={item.type} type="button" aria-pressed={method === item.type} onClick={() => { setMethod(item.type as FilingMethod); setNeedMethod(false); }}>
                {item.type === "email" ? "Email" : "Mail"}
              </button>
            ))}
          </div>
          {needMethod && <p className="care-note">Choose email or mail first.</p>}
          {method === "email" && <p className="care-note">No tracking number for email.</p>}
          <GlassDate label="Date sent" value={submittedOn} onChange={setSubmittedOn} />
          {method === "mail" && (
            <label className="dc-field">
              <span>Tracking number</span>
              <input value={tracking} maxLength={80} onChange={(event) => setTracking(event.target.value)} />
            </label>
          )}
        </>
      )}
      <button
        type="button"
        className="cm-btn cm-btn-primary"
        disabled={busy}
        onClick={() => {
          if (status === "submitted" && !method) {
            setNeedMethod(true);
            return;
          }
          onSave(status, status === "submitted" ? { method: method as FilingMethod, submittedOn, ...(method === "mail" && tracking.trim() ? { trackingNumber: tracking.trim() } : {}) } : undefined);
        }}
      >
        {busy ? "Saving…" : "Save status"}
      </button>
    </Modal>
  );
}

function Vault({ horseId, files, onChange }: { horseId: string; files: VaultFile[] | null; onChange: (files: VaultFile[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<VaultType>("coggins");
  const [title, setTitle] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const saved = await documentCenterApi.upload(horseId, file, { type, title: title.trim() || file.name, expiresOn });
      onChange([saved.document, ...(files ?? [])]);
      setTitle("");
      setExpiresOn("");
    } catch (err) {
      setError(errorText(err, "That file could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dc-vault">
      <h3>Other documents</h3>
      <p className="care-note">Private to you and people you share the horse with.</p>
      <div className="cm-seg" role="group" aria-label="Document type">
        {VAULT_TYPES.map((item) => (
          <button key={item.value} type="button" aria-pressed={type === item.value} onClick={() => setType(item.value)}>{item.label}</button>
        ))}
      </div>
      <label className="dc-field">
        <span>Title</span>
        <input value={title} maxLength={80} placeholder="Coggins 2026" onChange={(event) => setTitle(event.target.value)} />
      </label>
      <GlassDate label="Expires" value={expiresOn} onChange={setExpiresOn} />
      <button
        type="button"
        className={`cm-dropzone${drag ? " is-drag" : ""}`}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          const file = event.dataTransfer.files?.[0];
          if (file) void upload(file);
        }}
      >
        <span className="cm-dropzone-icon" aria-hidden="true"><DocIcon /></span>
        <strong>{busy ? "Uploading…" : drag ? "Drop to upload" : "Drop a PDF or photo here"}</strong>
        <small>PDF, JPG, PNG, or HEIC, up to 20 MB</small>
      </button>
      <input
        ref={input}
        className="dc-file"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/heic"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      {error && <p className="cm-error" role="alert">{error}</p>}
      {files === null ? (
        <p role="status">Loading documents…</p>
      ) : files.length === 0 ? (
        <p className="care-note">No other documents yet.</p>
      ) : (
        <ul className="dc-files">
          {files.map((file) => (
            <li key={file.id}>
              <span>
                <strong>{file.title}</strong>
                <small>{VAULT_TYPES.find((item) => item.value === file.type)?.label || file.type}{file.expiresOn ? ` · expires ${file.expiresOn}` : ""}</small>
              </span>
              <a className="cm-btn cm-btn-sm" href={documentCenterApi.filePath(horseId, file.id)} download={file.file?.name || file.title}>Download</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DocIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M7 3.5h7l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5z" />
      <path d="M14 3.5V9h5.5M8.5 13h7M8.5 16.5h5" />
    </svg>
  );
}

export function GlassDate({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const initial = value ? new Date(`${value}T12:00:00`) : new Date();
  const [cursor, setCursor] = useState(initial);
  const labelText = value
    ? new Date(`${value}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "Choose a date";
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const cells = monthCells(year, month);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="dc-date" ref={root}>
      <span>{label}</span>
      <button type="button" className="dc-date-btn" aria-expanded={open} onClick={() => setOpen((next) => !next)}>
        {labelText}
      </button>
      {open && (
        <div className="dc-cal gx-glass" role="dialog" aria-label={label}>
          <div className="dc-cal-head">
            <button type="button" aria-label="Previous month" onClick={() => setCursor(new Date(year, month - 1, 1))}>‹</button>
            <strong>{cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong>
            <button type="button" aria-label="Next month" onClick={() => setCursor(new Date(year, month + 1, 1))}>›</button>
          </div>
          <div className="dc-cal-grid">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <span key={day}>{day}</span>)}
            {cells.map((day, index) => day ? (
              <button
                key={day}
                type="button"
                className={value === day ? "is-on" : ""}
                onClick={() => {
                  onChange(day);
                  setOpen(false);
                }}
              >
                {Number(day.slice(8))}
              </button>
            ) : <span key={`empty-${index}`} />)}
          </div>
          {value && <button type="button" className="cm-btn cm-btn-sm" onClick={() => { onChange(""); setOpen(false); }}>Clear date</button>}
        </div>
      )}
    </div>
  );
}

function monthCells(year: number, month: number) {
  const first = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: first }, () => null);
  for (let day = 1; day <= count; day += 1) {
    cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  return cells;
}
