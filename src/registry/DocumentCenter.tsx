import { useEffect, useRef, useState } from "react";
import { ApiError } from "../api";
import { OWNERSHIP_DISCLAIMER } from "../care/api";
import { community, errorText, type HorseDetail } from "../components/community/api";
import {
  STATUS_STEPS,
  VAULT_TYPES,
  documentCenterApi,
  feeLine,
  isBreedRequired,
  progressLine,
  type FilingMethod,
  type FilingStatus,
  type PrefillValues,
  type RegistryForm,
  type RegistryGroup,
  type VaultFile,
  type VaultType,
} from "./documentCenterApi";
import "../care/care.css";
import "./document-center.css";

const METHODS: { value: FilingMethod; label: string }[] = [
  { value: "online", label: "Online" },
  { value: "mail", label: "Mail" },
  { value: "fax", label: "Fax" },
  { value: "email", label: "Email" },
];

/** Registry forms for this horse's breed, plus a private file vault. Hidden when the feature flag is off. */
export default function DocumentCenter({ horse, onBreed }: { horse: HorseDetail; onBreed: (breed: string) => void }) {
  const [groups, setGroups] = useState<RegistryGroup[] | null>(null);
  const [registry, setRegistry] = useState("");
  const [needBreed, setNeedBreed] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<RegistryForm | null>(null);
  const [vault, setVault] = useState<VaultFile[] | null>(null);
  const [hidden, setHidden] = useState(false);

  function load() {
    let live = true;
    setError("");
    setHidden(false);
    documentCenterApi
      .list(horse.id)
      .then((body) => {
        if (!live) return;
        setNeedBreed(false);
        setRegistry(body.registry);
        setGroups(body.groups ?? []);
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
      .catch(() => live && setVault([]));
    return () => {
      live = false;
    };
  }

  useEffect(() => load(), [horse.id, horse.breed]);

  if (hidden) return null;

  return (
    <section className="care-card gx-glass dc" aria-labelledby="dc-title">
      <div>
        <p className="care-kicker">Documents</p>
        <h2 id="dc-title">{registry === "AQHA" ? "AQHA forms" : registry === "JC" || registry === "Jockey Club" ? "Jockey Club forms" : "Registry forms"}</h2>
      </div>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {needBreed && <BreedChoice horse={horse} onSaved={onBreed} />}
      {!needBreed && open && (
        <FormDetail
          horseId={horse.id}
          registry={registry}
          doc={open}
          onBack={() => setOpen(null)}
          onFiling={(filing) => setOpen({ ...open, filing })}
        />
      )}
      {!needBreed && !open && groups === null && !error && <p role="status">Loading…</p>}
      {!needBreed && !open && groups && groups.length === 0 && !error && (
        <p className="care-note">No registry forms for this horse.</p>
      )}
      {!needBreed && !open && groups && groups.length > 0 && (
        <div className="dc-groups">
          {groups.map((group) => (
            <section key={group.category} aria-label={group.category}>
              <h3>{group.category}</h3>
              <ul className="reg-list">
                {group.documents.map((doc) => (
                  <li key={doc.key}>
                    <button type="button" className="dc-form" onClick={() => setOpen(doc)}>
                      <strong>{doc.title}</strong>
                      <small>{progressLine(doc) || "Nothing filled from Stayblz yet"}</small>
                      <small>{doc.whoSigns || "See who signs on the form"}</small>
                      <small>{doc.notarizationRequired ? "Notarization required" : "Notarization not required"}</small>
                      <small>{feeLine(doc)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Vault horseId={horse.id} files={vault} onChange={setVault} />
      <p className="care-note">{horse.disclaimer || OWNERSHIP_DISCLAIMER}</p>
    </section>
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

function FormDetail({
  horseId,
  registry,
  doc,
  onBack,
  onFiling,
}: {
  horseId: string;
  registry: string;
  doc: RegistryForm;
  onBack: () => void;
  onFiling: (filing: RegistryForm["filing"]) => void;
}) {
  const aqha = /aqha|quarter/i.test(registry);
  const [values, setValues] = useState<PrefillValues | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<FilingMethod>(doc.filing?.method || "mail");
  const [submittedOn, setSubmittedOn] = useState(doc.filing?.submittedOn || "");
  const [tracking, setTracking] = useState(doc.filing?.trackingNumber || "");
  const status = doc.filing?.status ?? "draft";

  useEffect(() => {
    if (aqha) return;
    let live = true;
    setBusy(true);
    documentCenterApi
      .prefill(horseId, doc.key)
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
  }, [aqha, horseId, doc.key]);

  async function download() {
    setBusy(true);
    setError("");
    try {
      const res = await documentCenterApi.prefill(horseId, doc.key);
      const type = res.headers.get("content-type") || "";
      if (type.includes("pdf")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${doc.title}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        if (status === "draft") await mark("downloaded");
        return;
      }
      const body = (await res.json()) as PrefillValues;
      if (body.mode === "values") setValues(body);
    } catch (err) {
      setError(errorText(err, "The prefilled form could not be downloaded."));
    } finally {
      setBusy(false);
    }
  }

  async function mark(next: FilingStatus) {
    setBusy(true);
    setError("");
    try {
      const body: { status: FilingStatus; method?: FilingMethod; submittedOn?: string; trackingNumber?: string } = { status: next };
      if (next === "submitted") {
        body.method = method;
        if (submittedOn) body.submittedOn = submittedOn;
        if (tracking.trim()) body.trackingNumber = tracking.trim();
      }
      const saved = await documentCenterApi.setStatus(horseId, doc.key, body);
      onFiling(saved.filing);
    } catch (err) {
      setError(errorText(err, "The status could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  const steps = doc.submission?.steps ?? [];
  return (
    <div className="dc-detail">
      <button type="button" className="cm-btn cm-btn-sm" onClick={onBack}>All forms</button>
      <h3>{doc.title}</h3>
      <p className="care-note">{progressLine(doc) || "Nothing filled from Stayblz yet"}</p>
      <p>{doc.whoSigns || "See the form for who signs."} {doc.notarizationRequired ? "Notarization is required." : "Notarization is not required."}</p>
      <p>{feeLine(doc)}</p>
      {doc.rush?.label && <p className="care-note">{doc.rush.label}. Stayblz leaves the rush box unchecked.</p>}
      {aqha ? (
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void download()}>
          {busy ? "Preparing…" : "Download prefilled PDF"}
        </button>
      ) : (
        <ValuesPanel values={values} busy={busy} />
      )}
      {values && aqha && <ValuesPanel values={values} busy={false} />}
      {steps.length > 0 && (
        <div>
          <h4>Where to send it</h4>
          <ol className="dc-steps">
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      )}
      <StatusTracker status={status} filing={doc.filing} />
      {status !== "submitted" && status !== "accepted" && status !== "returned" && (
        <div className="dc-status-actions">
          {status === "draft" && <button type="button" className="cm-btn" disabled={busy} onClick={() => void mark("downloaded")}>Mark downloaded</button>}
          {(status === "draft" || status === "downloaded") && (
            <button type="button" className="cm-btn" disabled={busy} onClick={() => void mark("signed_uploaded")}>Mark signed and uploaded</button>
          )}
        </div>
      )}
      {(status === "signed_uploaded" || status === "downloaded" || status === "draft") && (
        <form
          className="dc-submit"
          onSubmit={(event) => {
            event.preventDefault();
            void mark("submitted");
          }}
        >
          <div className="cm-seg" role="group" aria-label="How you sent it">
            {METHODS.map((item) => (
              <button key={item.value} type="button" aria-pressed={method === item.value} onClick={() => setMethod(item.value)}>{item.label}</button>
            ))}
          </div>
          <label className="dc-field">
            <span>Date sent</span>
            <input type="date" value={submittedOn} onChange={(event) => setSubmittedOn(event.target.value)} />
          </label>
          <label className="dc-field">
            <span>Tracking number</span>
            <input value={tracking} maxLength={80} onChange={(event) => setTracking(event.target.value)} />
          </label>
          <button type="submit" className="cm-btn cm-btn-primary" disabled={busy}>Mark submitted</button>
        </form>
      )}
      {status === "submitted" && (
        <div className="dc-status-actions">
          <button type="button" className="cm-btn" disabled={busy} onClick={() => void mark("accepted")}>Mark accepted</button>
          <button type="button" className="cm-btn" disabled={busy} onClick={() => void mark("returned")}>Mark returned</button>
        </div>
      )}
      <p className="care-note">This tracker is your record. Stayblz does not show the registry as having verified the form.</p>
      {error && <p className="cm-error" role="alert">{error}</p>}
    </div>
  );
}

function ValuesPanel({ values, busy }: { values: PrefillValues | null; busy: boolean }) {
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

function StatusTracker({ status, filing }: { status: FilingStatus; filing: RegistryForm["filing"] }) {
  const order = ["draft", "downloaded", "signed_uploaded", "submitted"];
  const at = order.indexOf(status);
  return (
    <div>
      <h4>Your filing record</h4>
      <ol className="dc-tracker">
        {STATUS_STEPS.filter((step) => step.status !== "accepted" && step.status !== "returned").map((step, index) => (
          <li key={step.status} className={step.status === status ? "is-now" : at > index ? "is-done" : ""}>{step.label}</li>
        ))}
        <li className={status === "accepted" ? "is-now" : ""}>Accepted</li>
        <li className={status === "returned" ? "is-now" : ""}>Returned</li>
      </ol>
      {status === "submitted" && (
        <p className="care-note">
          Sent {filing?.method ? `by ${filing.method}` : ""}{filing?.submittedOn ? ` on ${filing.submittedOn}` : ""}
          {filing?.trackingNumber ? `. Tracking ${filing.trackingNumber}` : ""}.
        </p>
      )}
    </div>
  );
}

function Vault({ horseId, files, onChange }: { horseId: string; files: VaultFile[] | null; onChange: (files: VaultFile[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<VaultType>("coggins");
  const [title, setTitle] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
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
      <label className="dc-field">
        <span>Expires</span>
        <input type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} />
      </label>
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
      <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Uploading…" : "Upload a document"}
      </button>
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
