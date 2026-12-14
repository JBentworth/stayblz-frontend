import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { GlassDate, SendChoice, StatusSheet, StatusTracker, ValuesPanel } from "../../registry/DocumentCenter";
import {
  feeLine,
  titleCase,
  type FilingMethod,
  type FilingStatus,
  type PrefillValues,
  type RegistryForm,
} from "../../registry/documentCenterApi";
import { community, errorText } from "../community/api";
import { CatalogEntry } from "../auction/CatalogEntry";
import "../community/community-glass.css";
import "../../care/care.css";
import "../../registry/document-center.css";
import {
  breedingReportApi,
  draftsFrom,
  isDenied,
  isHidden,
  readPrefill,
  type BreedingView,
  type MareDraft,
} from "./breedingReportApi";
import "./breeding-report.css";

const METHODS: Record<string, string> = {
  live_cover: "Live cover",
  cooled: "Cooled",
  frozen: "Frozen",
};

const JC_FEE = "https://www.registry.jockeyclub.com/registry.cfm?page=tjcFeeSchedule";
const pendingKey = (id: string) => `stayblz.breeding-agent.${id}`;

function methodLabel(method: string) {
  return METHODS[method] || method.replace(/_/g, " ");
}

function confirmedCount(mares: MareDraft[]) {
  return mares.filter((mare) => mare.confirmed && mare.name.trim()).length;
}

function asForm(view: BreedingView): RegistryForm {
  return {
    key: view.documentKey,
    title: view.form,
    onlineUrl: view.onlineUrl,
    fillable: view.fillable,
    submission: view.submission,
    fees: view.fees,
    feeNote: view.feeNote,
    filing: view.report
      ? {
          status: view.report.status,
          method: view.report.method,
          submittedOn: view.report.submittedOn,
          trackingNumber: view.report.trackingNumber,
        }
      : { status: "draft" },
  };
}

function FeeLine({ view }: { view: BreedingView }) {
  const sourced = (view.fees ?? []).filter((fee) => typeof fee.amountUsd === "number" && fee.sourceUrl);
  if (view.registry === "JC" && !sourced.length) {
    return (
      <p className="br-fee">
        <a href={JC_FEE} target="_blank" rel="noreferrer">Check current fee</a>
      </p>
    );
  }
  if (!sourced.length) return <p className="br-fee">{view.feeNote || feeLine(asForm(view))}</p>;
  return (
    <p className="br-fee">
      {sourced.map((fee) => (
        <span key={fee.label}>
          {fee.label}: ${fee.amountUsd}
          {fee.sourceUrl ? <> · <a href={fee.sourceUrl} target="_blank" rel="noreferrer">Fee source</a></> : null}
        </span>
      ))}
    </p>
  );
}

function CheckIcon() {
  return (
    <svg className="br-check" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.2 6.4 11.1 12.5 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ConfirmToggle({ on, onLabel, offLabel, onClick }: { on: boolean; onLabel: string; offLabel: string; onClick: () => void }) {
  return (
    <button type="button" className={`br-toggle${on ? " is-on" : ""}`} aria-pressed={on} onClick={onClick}>
      {on && <CheckIcon />}
      {on ? onLabel : offLabel}
    </button>
  );
}

function MareEditor({
  mare,
  methods,
  registry,
  onChange,
}: {
  mare: MareDraft;
  methods: string[];
  registry: string;
  onChange: (next: MareDraft) => void;
}) {
  const loc = useLocation();
  return (
    <article className="br-mare">
      <div className="br-mare-head">
        <strong>{mare.name || "New mare"}</strong>
        <CatalogEntry show={mare.catalog} horse={{ name: mare.name, sire: mare.sire, dam: mare.dam, year: mare.foaled }} from={loc.pathname} />
        <ConfirmToggle on={mare.confirmed} onLabel="Confirmed" offLabel="Confirm mare" onClick={() => onChange({ ...mare, confirmed: !mare.confirmed })} />
      </div>
      {mare.fromStayblz && <p className="care-note">From a Stayblz booking. She stays off the report until you confirm her.</p>}
      {!mare.fromStayblz && (
        <div className="br-add">
          <label className="dc-field">
            <span>Mare</span>
            <input value={mare.name} maxLength={80} onChange={(event) => onChange({ ...mare, name: event.target.value })} />
          </label>
          <label className="dc-field">
            <span>Registration number</span>
            <input value={mare.registrationNumber} maxLength={40} onChange={(event) => onChange({ ...mare, registrationNumber: event.target.value })} />
          </label>
          <label className="dc-field">
            <span>Owner of record</span>
            <input value={mare.ownerOfRecord} maxLength={120} onChange={(event) => onChange({ ...mare, ownerOfRecord: event.target.value })} />
          </label>
        </div>
      )}
      {mare.fromStayblz && (mare.registrationNumber || mare.ownerOfRecord) && (
        <p className="care-note">{[mare.registrationNumber, mare.ownerOfRecord].filter(Boolean).join(" · ")}</p>
      )}
      {registry === "JC" ? (
        <p className="br-live">Live cover only (Jockey Club rules)</p>
      ) : (
        <div className="cm-seg" role="group" aria-label={`Breeding method for ${mare.name || "this mare"}`}>
          {methods.map((method) => (
            <button key={method} type="button" aria-pressed={mare.method === method} onClick={() => onChange({ ...mare, method })}>
              {methodLabel(method)}
            </button>
          ))}
        </div>
      )}
      <div className="br-dates">
        <GlassDate label="First cover" value={mare.coverStart} onChange={(coverStart) => onChange({ ...mare, coverStart })} />
        <GlassDate label="Last cover" value={mare.coverEnd} onChange={(coverEnd) => onChange({ ...mare, coverEnd })} />
      </div>
      <ConfirmToggle on={mare.datesConfirmed} onLabel="Dates confirmed" offLabel="Confirm dates" onClick={() => onChange({ ...mare, datesConfirmed: !mare.datesConfirmed })} />
    </article>
  );
}

function pendingRecord(stallionId: string): { id: string; requestedOn: string } | null {
  const raw = sessionStorage.getItem(pendingKey(stallionId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { id?: string; requestedOn?: string };
    if (parsed?.id) return { id: parsed.id, requestedOn: parsed.requestedOn || "" };
  } catch {
    return { id: raw, requestedOn: "" };
  }
  return null;
}

function requestDate(value: string) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function RequestAccess({ stallionId, exists, owner }: { stallionId: string; exists: boolean; owner?: boolean }) {
  const [pending, setPending] = useState(() => pendingRecord(stallionId));
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function choose(next: File | null) {
    setFile(next);
    setError("");
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const saved = await breedingReportApi.requestAgent(stallionId, file);
      const record = { id: saved.agent.id, requestedOn: new Date().toISOString() };
      sessionStorage.setItem(pendingKey(stallionId), JSON.stringify(record));
      setPending(record);
      setFile(null);
    } catch (err) {
      setError(errorText(err, "The request could not be sent."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="br br-card gx-glass" aria-label="Request agent access">
      <h2>Breeding report</h2>
      <p>{owner ? "To prepare this report, upload your registry papers or farm agent proof for staff review." : "Only a registry-documented owner, or an agent Stayblz has approved, can prepare this report."}</p>
      {exists && <p className="br-on-file">Season report on file</p>}
      {pending ? (
        <p className="br-pending" role="status">Request pending{requestDate(pending.requestedOn) ? ` · ${requestDate(pending.requestedOn)}` : ""}</p>
      ) : (
        <>
          {!owner && <h3>Request agent access</h3>}
          <button
            type="button"
            className={`cm-dropzone${drag ? " is-drag" : ""}`}
            disabled={busy}
            onClick={() => document.getElementById(`br-proof-${stallionId}`)?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDrag(false);
              const file = event.dataTransfer.files?.[0];
              if (file) choose(file);
            }}
          >
            <strong>{file ? file.name : drag ? "Drop to attach" : "Drop proof of the farm relationship"}</strong>
            <small>JPG, PNG, WebP, or PDF</small>
          </button>
          <input
            id={`br-proof-${stallionId}`}
            className="dc-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />
          {file && (
            <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void upload()}>
              {busy ? "Sending…" : "Send request"}
            </button>
          )}
        </>
      )}
      {error && <p className="cm-error" role="alert">{error}</p>}
    </section>
  );
}

/** The season's breeding report. Hidden unless the feature is on and this viewer may open it. */
export default function BreedingReport({
  stallionId,
  seasonYear,
  signedIn,
  owner = false,
  stallionName = "",
  registration = "",
}: {
  stallionId: string;
  seasonYear: number;
  signedIn: boolean;
  owner?: boolean;
  stallionName?: string;
  registration?: string;
}) {
  const flags = useFeatures();
  const [season, setSeason] = useState(seasonYear);
  const [view, setView] = useState<BreedingView | null>(null);
  const [mares, setMares] = useState<MareDraft[]>([]);
  const [exists, setExists] = useState(false);
  const [denied, setDenied] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [values, setValues] = useState<PrefillValues | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sheet, setSheet] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setSeason(seasonYear), [seasonYear, stallionId]);

  useEffect(() => {
    if (!flags.stallionBreedingReport) return;
    const controller = new AbortController();
    let live = true;
    setReady(false);
    breedingReportApi
      .exists(stallionId, season, controller.signal)
      .then((body) => live && setExists(!!body.exists))
      .catch(() => live && setExists(false));
    if (!signedIn) {
      setView(null);
      setDenied(false);
      setHidden(true);
      setReady(true);
      return () => controller.abort();
    }
    const loadReport = () => breedingReportApi
      .load(stallionId, season, controller.signal)
      .then((body) => {
        if (!live) return;
        sessionStorage.removeItem(pendingKey(stallionId));
        setView(body);
        setMares(draftsFrom(body));
        setDenied(false);
        setHidden(false);
        setReady(true);
      })
      .catch((err) => {
        if (!live || (err instanceof DOMException && err.name === "AbortError")) return;
        setView(null);
        setDenied(isDenied(err));
        setHidden(!isDenied(err));
        setReady(true);
        if (!isDenied(err) && !isHidden(err) && !(err instanceof ApiError && err.status === 401)) {
          setError(errorText(err, "The breeding report could not be opened."));
        }
      });
    if (!owner) {
      loadReport();
      return () => {
        live = false;
        controller.abort();
      };
    }
    void (async () => {
      try {
        const me = await community.me();
        const horses = me.person ? (await community.personHorses(me.person.id)).horses : [];
        if (!live) return;
        const known = horses.some((horse) => horse.registryDocumented !== undefined || horse.ownershipStatus !== undefined);
        const reg = registration.trim().toUpperCase();
        const name = stallionName.trim().toLowerCase();
        const documented = horses.some((horse) => {
          const yes = horse.registryDocumented === true || horse.ownershipStatus === "registry_documented";
          if (!yes) return false;
          const horseReg = (horse.registrationNumber ?? "").trim().toUpperCase();
          if (reg && horseReg === reg) return true;
          return !reg && horse.name.trim().toLowerCase() === name;
        });
        if (known && !documented) {
          setView(null);
          setDenied(true);
          setHidden(false);
          setReady(true);
          return;
        }
      } catch {
        /* Fall through and ask the report endpoint. */
      }
      if (live) loadReport();
    })();
    return () => {
      live = false;
      controller.abort();
    };
  }, [flags.stallionBreedingReport, owner, registration, season, signedIn, stallionId, stallionName]);

  useEffect(() => {
    if (!view || view.fillable || !view.report) return;
    let live = true;
    breedingReportApi
      .prefill(stallionId, season)
      .then((res) => readPrefill(res))
      .then((body) => live && body.values && setValues(body.values))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [season, stallionId, view]);

  if (!flags.stallionBreedingReport) return null;
  if (!ready) return null;
  if (!view) {
    if (denied && signedIn) return <RequestAccess stallionId={stallionId} exists={exists} owner={owner} />;
    if (exists) return <p className="br-on-file">Season report on file</p>;
    if (error && !hidden) return <p className="cm-error" role="alert">{error}</p>;
    return null;
  }

  const years = [seasonYear - 1, seasonYear, seasonYear + 1];
  const count = confirmedCount(mares);
  const form = asForm({ ...view, report: view.report });
  const status = view.report?.status ?? "draft";

  function update(key: string, next: MareDraft) {
    setMares((rows) => rows.map((row) => (row.key === key ? next : row)));
  }

  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await breedingReportApi.save(stallionId, season, mares);
      setView((current) => current && {
        ...current,
        report: {
          id: saved.report.id,
          status: saved.report.status,
          method: current.report?.method,
          submittedOn: current.report?.submittedOn,
          trackingNumber: current.report?.trackingNumber,
          mares: saved.report.mares,
        },
      });
      setNotice(`${saved.report.mares.length} ${saved.report.mares.length === 1 ? "mare" : "mares"} saved. Unconfirmed mares were left off.`);
    } catch (err) {
      setError(errorText(err, "The report could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setError("");
    try {
      const res = await breedingReportApi.prefill(stallionId, season);
      const body = await readPrefill(res);
      if (body.pdf) {
        const url = URL.createObjectURL(body.pdf);
        const link = document.createElement("a");
        link.href = url;
        link.download = "stallion-breeding-report.pdf";
        link.click();
        URL.revokeObjectURL(url);
        if (status === "draft") await mark("downloaded");
      } else if (body.values) setValues(body.values);
    } catch (err) {
      setError(errorText(err, "The form could not be prepared."));
    } finally {
      setBusy(false);
    }
  }

  async function mark(next: FilingStatus, extra?: { method?: FilingMethod; submittedOn?: string; trackingNumber?: string }) {
    setBusy(true);
    setError("");
    try {
      const saved = await breedingReportApi.setStatus(stallionId, { seasonYear: season, status: next, ...extra });
      setView((current) => current && {
        ...current,
        report: {
          id: current.report?.id || "",
          mares: current.report?.mares || [],
          status: saved.filing.status,
          method: saved.filing.method,
          submittedOn: saved.filing.submittedOn,
          trackingNumber: saved.filing.trackingNumber,
        },
      });
      setSheet(false);
    } catch (err) {
      setError(errorText(err, "The status could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="br br-card gx-glass" aria-label="Breeding report">
      <div className="br-row">
        <h2>Breeding report</h2>
        <span className="care-note">{view.access === "agent" ? "Approved agent" : "Registry-documented owner"}</span>
      </div>
      <h3>{titleCase(view.form)}</h3>
      <div className="cm-seg" role="group" aria-label="Breeding season">
        {years.map((year) => (
          <button key={year} type="button" aria-pressed={season === year} onClick={() => setSeason(year)}>{year}</button>
        ))}
      </div>
      <p className="br-count">{count} {count === 1 ? "mare" : "mares"} confirmed</p>
      <div className="br-mares">
        {mares.map((mare) => (
          <MareEditor key={mare.key} mare={mare} methods={view.breedingMethods} registry={view.registry} onChange={(next) => update(mare.key, next)} />
        ))}
      </div>
      <button
        type="button"
        className="cm-btn"
        onClick={() => setMares((rows) => [...rows, {
          key: `added-${rows.length}-${Date.now()}`,
          inquiryId: null,
          name: "",
          registrationNumber: "",
          ownerOfRecord: "",
          method: view.breedingMethods[0] || "live_cover",
          confirmed: false,
          datesConfirmed: false,
          coverStart: "",
          coverEnd: "",
          fromStayblz: false,
        }])}
      >
        Add a mare
      </button>
      <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void save()}>
        {busy ? "Saving…" : "Save report"}
      </button>
      {notice && <p role="status">{notice}</p>}
      <FeeLine view={view} />
      <p>
        <a className="br-deadline" href={view.deadlineSource} target="_blank" rel="noreferrer">{view.deadline}</a>
      </p>
      {view.fillable ? (
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void download()}>Download prefilled PDF</button>
      ) : (
        <>
          <ValuesPanel values={values} busy={false} />
          {!values && view.onlineUrl && <a className="cm-btn cm-btn-primary" href={view.onlineUrl} target="_blank" rel="noreferrer">Open on Jockey Club</a>}
        </>
      )}
      {view.registry === "AQHA" && <SendChoice horseName={view.stallion.name} doc={form} />}
      <StatusTracker status={status} filing={form.filing} />
      <button type="button" className="cm-btn" onClick={() => setSheet(true)}>Update status</button>
      {sheet && <StatusSheet doc={form} busy={busy} onClose={() => setSheet(false)} onSave={(next, extra) => void mark(next, extra)} />}
      <p className="care-note">Stayblz never submits this report. The farm signs it and files it.</p>
      {error && <p className="cm-error" role="alert">{error}</p>}
    </section>
  );
}
