import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useWorkspace } from "../workspace";
import { useFeatures } from "../features/flags";
import { useBarnInventory } from "../barnInventory";
import { useReproApi } from "./api";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { MarePhotosProvider, useMarePhotos } from "./MarePhotos";
import MareThumb from "./MareThumb";
import { myHorseProfilePath } from "./marePhoto";
import type { Mare } from "./types";
import {
  calendarDay,
  cleanDays,
  expectedFoalingFrom,
  formatDay,
  formatDays,
  latestDay,
  mareBreedDates,
  mareConceptionDate,
  mareExpectedFoalingDate,
  mareFoaledAt,
  mareInFoalTo,
} from "./dates";
import { reproError } from "./errors";
import {
  boolSelect,
  fromLocalInput,
  intOrNull,
  numOrNull,
  parseBool,
  showDay,
  showWhen,
  toLocalInput,
  todayDay,
} from "./format";
import {
  CHECK_LABEL,
  CYCLE_LABEL,
  INDUCTION_LABEL,
  METHOD_LABEL,
  METHOD_ORDER,
  PREG_LABEL,
  ROLE_LABEL,
  STATUS_LABEL,
} from "./labels";
import PrivateImage from "./PrivateImage";
import ReproSheet from "./ReproSheet";
import SharePanel from "./SharePanel";
import TimingPanel from "./TimingPanel";
import UltrasoundScan from "./UltrasoundScan";
import Walkthrough from "./Walkthrough";
import BarnClientPicker, { useBarnClients } from "./BarnClientPicker";
import { ServiceFields, ServicePills } from "./ServiceMode";
import StallionPicker from "./StallionPicker";
import { actualStallionName, stallionPayload } from "./stallionName";
import { readServiceMode, servicePayload } from "./service";
import type {
  BillingPreset,
  BreedingMethod,
  Check,
  CheckDraft,
  CheckType,
  Cycle,
  InductionAgent,
  InductionPref,
  MareDetail as MareDetailData,
  Media,
  Pregnancy,
  PregnancyStatus,
  ReproStatus,
  ServiceMode,
} from "./types";

const emptyCheck = (): CheckDraft => ({
  cycleId: null,
  embryoTransferId: null,
  checkedAt: new Date().toISOString(),
  checkType: "ultrasound",
  leftFollicleMm: null,
  rightFollicleMm: null,
  uterineEdemaGrade: null,
  cervixTone: "",
  clPresent: null,
  ovulationDetected: null,
  pregnancyStatus: "unknown",
  gestationalDays: null,
  vesicleSizeMm: null,
  heartbeatDetected: null,
  treatmentGiven: "",
  notes: "",
  serviceMode: "in_house",
  providerName: "",
  locationName: "",
});

function draftFrom(check: Check): CheckDraft {
  return {
    cycleId: check.cycleId,
    embryoTransferId: check.embryoTransferId,
    checkedAt: check.checkedAt,
    checkType: check.checkType,
    leftFollicleMm: check.leftFollicleMm,
    rightFollicleMm: check.rightFollicleMm,
    uterineEdemaGrade: check.uterineEdemaGrade,
    cervixTone: check.cervixTone,
    clPresent: check.clPresent,
    ovulationDetected: check.ovulationDetected,
    pregnancyStatus: check.pregnancyStatus,
    gestationalDays: check.gestationalDays,
    vesicleSizeMm: check.vesicleSizeMm,
    heartbeatDetected: check.heartbeatDetected,
    treatmentGiven: check.treatmentGiven,
    notes: check.notes,
    serviceMode: readServiceMode(check.serviceMode),
    providerName: check.providerName ?? "",
    locationName: check.locationName ?? "",
  };
}

export default function MareDetail({ horseId }: { horseId: string }) {
  const { active } = useWorkspace();
  const stableId = active?.id ?? "";
  const api = useReproApi(stableId);
  const barn = useBarnInventory();
  const [mares, setMares] = useState<Mare[]>([]);

  useEffect(() => {
    if (!stableId) return;
    api.mares().then((body) => setMares(body.mares ?? [])).catch(() => setMares([]));
  }, [api, stableId]);

  return (
    <MarePhotosProvider
      stableId={stableId}
      mares={mares}
      recips={[]}
      barn={barn.items ?? []}
      apiPatchMare={(id, body) => api.patchMare(id, body)}
      onBarnReload={() => barn.reload()}
    >
      <MareDetailBody horseId={horseId} />
    </MarePhotosProvider>
  );
}

function MareDetailBody({ horseId }: { horseId: string }) {
  const { active } = useWorkspace();
  const stableId = active?.id ?? "";
  const staff = active?.role === "owner" || active?.role === "manager";
  const flags = useFeatures();
  const api = useReproApi(stableId);
  const [openCheck, setOpenCheck] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checkDay, setCheckDay] = useState(todayDay());
  const [checkResult, setCheckResult] = useState<"pregnant" | "open">("pregnant");
  const [checkNotes, setCheckNotes] = useState("");
  const [checkVet, setCheckVet] = useState("");
  const photos = useMarePhotos();
  const [data, setData] = useState<MareDetailData | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<CheckDraft>(emptyCheck);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [mediaByCheck, setMediaByCheck] = useState<Record<string, Media[]>>({});
  const [presets, setPresets] = useState<BillingPreset[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [walkOpen, setWalkOpen] = useState(false);
  const [method, setMethod] = useState<BreedingMethod>("cooled_ai");
  const [pref, setPref] = useState<InductionPref>("deslorelin");
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const [checkOpen, setCheckOpen] = useState(params.get("check") === "1");
  const clients = useBarnClients(stableId);

  const reload = () => {
    if (!stableId) return;
    api
      .mare(horseId)
      .then(async (body) => {
        setData(body);
        setError("");
        const media: Record<string, Media[]> = {};
        await Promise.all(
          (body.checks ?? []).slice(0, 8).map(async (check) => {
            const listed = await api.listMedia(check.id).catch(() => ({ media: [] as Media[] }));
            media[check.id] = listed.media ?? [];
          }),
        );
        setMediaByCheck(media);
      })
      .catch((reason) => setError(reproError(reason)));
  };

  useEffect(() => {
    reload();
    if (staff) api.presets().then((body) => setPresets(body.presets ?? [])).catch(() => setPresets([]));
  }, [horseId, stableId, staff]);

  const allMedia = useMemo(() => Object.values(mediaByCheck).flat(), [mediaByCheck]);

  if (!stableId) return <p>Choose a stable first.</p>;
  if (error && !data) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading mare…</p>;

  const mare = data.mare;

  const saveTimelineCheck = async (result: "pregnant" | "open") => {
    setBusy(true);
    try {
      await api.createCheck({
        ...emptyCheck(),
        memberHorseId: horseId,
        checkType: "pregnancy_check",
        checkedAt: `${checkDay || todayDay()}T12:00:00.000Z`,
        pregnancyStatus: result,
        notes: checkNotes,
        providerName: checkVet,
      });
      setConfirmOpen(false);
      setOpenCheck(false);
      reload();
    } catch (reason) {
      setError(reproError(reason));
    } finally {
      setBusy(false);
    }
  };

  const saveCheck = async () => {
    setBusy(true);
    try {
      const saved = editingId
        ? await api.patchCheck(editingId, draft)
        : await api.createCheck({ ...draft, memberHorseId: horseId });
      const checkId = saved.check.id;
      for (const file of pendingFiles) {
        await api.uploadMedia(checkId, file, file.type || "image/jpeg");
      }
      setPendingFiles([]);
      setEditingId(null);
      setDraft(emptyCheck());
      setCheckOpen(false);
      if (params.get("check")) setParams({}, { replace: true });
      reload();
    } catch (reason) {
      setError(reproError(reason, "The mare check couldn't be saved."));
    } finally {
      setBusy(false);
    }
  };

  const bill = async (presetId: string, extra: Record<string, unknown>) => {
    try {
      await api.charge({ memberHorseId: horseId, presetId, ...extra });
      reload();
    } catch (reason) {
      setError(reproError(reason, "The charge couldn't be created."));
    }
  };

  return (
    <div className="rp-page">
      <header className="rp-head gx-glass">
        <div className="rp-mare-drawer-hero">
          <MareThumb
            name={mare.horseName}
            src={photos.photoFor(mare.memberHorseId, mare)}
            size={88}
            camera
            onUpload={(file) => void photos.uploadMarePhoto(mare, file)}
          />
        <div>
          <p className="rp-kicker">Mare detail</p>
          <h1>{mare.horseName}</h1>
          <HorsePedigreeLine horse={mare} wrap />
          {myHorseProfilePath(mare.ownerHorseId) ? (
            <p><Link to={myHorseProfilePath(mare.ownerHorseId)!}>My Horse profile</Link></p>
          ) : null}
          <p>
            {ROLE_LABEL[mare.role]} · {STATUS_LABEL[mare.reproductiveStatus]}
            {mare.ownership === "client" && mare.clientName ? ` · ${mare.clientName}` : " · Stable-owned"}
          </p>
          <ServicePills serviceMode={mare.serviceMode} providerName={mare.providerName} locationName={mare.locationName} />
        </div>
        </div>
        <div className="rp-actions">
          <Link className="rp-btn" to="/workspace/reproduction?tab=mares">All mares</Link>
          <button type="button" className="rp-btn" onClick={() => setWalkOpen(true)}>Live Ultrasound AI</button>
          <button type="button" className="rp-btn is-primary" onClick={() => { setEditingId(null); setDraft(emptyCheck()); setCheckOpen(true); }}>Log mare check</button>
          <button type="button" className="rp-btn" onClick={() => setShareOpen(true)}>Share Client Update</button>
        </div>
      </header>
      {error ? <p role="alert">{error}</p> : null}

      <MareProfile
        mare={mare}
        pregnancy={data.pregnancy}
        cycles={data.cycles}
        clients={clients}
        onSave={async (body) => {
          await api.patchMare(horseId, body);
          reload();
        }}
      />

      <CycleEditor
        horseId={horseId}
        cycles={data.cycles}
        onSave={async (body, id) => {
          if (id) await api.patchCycle(id, body);
          else await api.createCycle({ ...body, memberHorseId: horseId });
          reload();
        }}
        onCancel={async (id) => {
          await api.cancelCycle(id);
          reload();
        }}
      />

      {checkOpen ? (
        <ReproSheet title={editingId ? "Edit mare check" : "Log mare check"} onClose={() => { setCheckOpen(false); setEditingId(null); }} wide>
          <CheckFields draft={draft} setDraft={setDraft} cycles={data.cycles} />
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-method">Breeding method for timing</label>
              <select id="rp-method" value={method} onChange={(e) => setMethod(e.target.value as BreedingMethod)}>
                {METHOD_ORDER.map((id) => <option key={id} value={id}>{METHOD_LABEL[id]}</option>)}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-pref">Induction preference</label>
              <select id="rp-pref" value={pref} onChange={(e) => setPref(e.target.value as InductionPref)}>
                <option value="deslorelin">Deslorelin</option>
                <option value="natural">Natural</option>
                <option value="hcg">hCG</option>
              </select>
            </div>
          </div>
          <div className="rp-actions">
            <label className="rp-btn">
              Add ultrasound photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setPendingFiles((current) => [...current, file]);
                }}
              />
            </label>
            <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void saveCheck()}>
              {busy ? "Saving…" : "Save check"}
            </button>
          </div>
          {pendingFiles.length ? <p className="rp-muted">{pendingFiles.length} photo{pendingFiles.length === 1 ? "" : "s"} will upload after save.</p> : null}
        </ReproSheet>
      ) : null}

      <TimingPanel
        stableId={stableId}
        leftFollicleMm={draft.leftFollicleMm}
        rightFollicleMm={draft.rightFollicleMm}
        uterineEdemaGrade={draft.uterineEdemaGrade}
        breedingMethod={method}
        inductionPreference={pref}
      />

      <UltrasoundScan
        stableId={stableId}
        horseId={horseId}
        checkId={editingId}
        onApply={(patch) => setDraft((current) => ({ ...current, ...patch, pregnancyStatus: patch.pregnancyStatus ?? current.pregnancyStatus }))}
      />

      {staff ? (
        <section className="rp-card gx-glass">
          <h2>Barn Office billing</h2>
          <p className="rp-muted">One-tap breeding charges for this mare. Owners and managers only.</p>
          <div className="rp-actions">
            {presets.map((preset) => (
              <button key={preset.id} type="button" className="rp-btn" onClick={() => void bill(preset.id, { checkId: data.checks[0]?.id })}>
                {preset.label}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {flags.pregnancyCheckedOpen && (data.pregnancyHistory ?? []).some((row) => row.status === "open") ? (
        <section className="rp-card gx-glass">
          <h2>Pregnancy history</h2>
          <ul className="rp-list">
            {(data.pregnancyHistory ?? []).filter((row) => row.status === "open").map((row) => (
              <li key={row.id} className="rp-row">
                <p>
                  Bred to {row.stallionName || "stallion not set"} {formatDay(row.conceptionDate) || showDay(row.conceptionDate)}
                  {" — "}checked open {formatDay(row.updatedAt) || showDay(row.updatedAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rp-card gx-glass">
        <div className="rp-actions">
          <h2>Check timeline</h2>
          {flags.pregnancyCheckedOpen && data.pregnancy ? (
            <button type="button" className="rp-btn is-primary" onClick={() => { setCheckDay(todayDay()); setCheckResult("pregnant"); setCheckNotes(""); setCheckVet(""); setOpenCheck(true); }}>
              Add check
            </button>
          ) : null}
        </div>
        <ul className="rp-list">
          {data.checks.map((check) => (
            <li key={check.id} className="rp-row">
              <div>
                <strong>{CHECK_LABEL[check.checkType]} · {showWhen(check.checkedAt)}</strong>
                <p className="rp-muted">
                  L {check.leftFollicleMm ?? "—"} mm · R {check.rightFollicleMm ?? "—"} mm · Edema {check.uterineEdemaGrade ?? "—"} · {PREG_LABEL[check.pregnancyStatus]}
                </p>
                <ServicePills serviceMode={check.serviceMode} providerName={check.providerName} locationName={check.locationName} />
                {check.billingChargeId ? <span className="rp-badge-billed">Billed</span> : null}
                <div className="rp-gallery">
                  {(mediaByCheck[check.id] ?? []).map((item) => (
                    <figure key={item.id}>
                      <PrivateImage stableId={stableId} mediaId={item.id} alt="Ultrasound" />
                      <button type="button" className="rp-btn" onClick={() => void api.deleteMedia(item.id).then(reload)}>Delete</button>
                    </figure>
                  ))}
                </div>
              </div>
              <div className="rp-actions">
                <button
                  type="button"
                  className="rp-btn"
                  onClick={() => {
                    setEditingId(check.id);
                    setDraft(draftFrom(check));
                    setCheckOpen(true);
                  }}
                >
                  Edit
                </button>
                {staff && !check.billingChargeId ? (
                  <button type="button" className="rp-btn" onClick={() => void bill("palp_ultrasound", { checkId: check.id })}>Bill check</button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {openCheck ? (
        <ReproSheet title="Add check" onClose={() => setOpenCheck(false)}>
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-open-day">Date</label>
              <input id="rp-open-day" type="date" value={checkDay} onChange={(e) => setCheckDay(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-open-result">Result</label>
              <select id="rp-open-result" value={checkResult} onChange={(e) => setCheckResult(e.target.value as "pregnant" | "open")}>
                <option value="pregnant">Pregnant</option>
                <option value="open">Open</option>
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-open-vet">Vet</label>
              <input id="rp-open-vet" value={checkVet} onChange={(e) => setCheckVet(e.target.value)} />
            </div>
            <div className="rp-field is-wide">
              <label htmlFor="rp-open-notes">Notes</label>
              <textarea id="rp-open-notes" value={checkNotes} onChange={(e) => setCheckNotes(e.target.value)} />
            </div>
          </div>
          <div className="rp-actions">
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy}
              onClick={() => {
                if (checkResult === "open") {
                  setConfirmOpen(true);
                  return;
                }
                void saveTimelineCheck("pregnant");
              }}
            >
              Save check
            </button>
          </div>
        </ReproSheet>
      ) : null}

      {confirmOpen ? (
        <ReproSheet title={`Mark ${mare.horseName} open?`} onClose={() => setConfirmOpen(false)}>
          <p>
            This closes the pregnancy to {data.pregnancy?.stallionName || "the stallion"} and removes her from the foaling list and foal watch.
          </p>
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => setConfirmOpen(false)}>Cancel</button>
            <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void saveTimelineCheck("open")}>
              Mark open
            </button>
          </div>
        </ReproSheet>
      ) : null}

      {data.pregnancy ? (
        <PregnancyCard
          mare={mare}
          pregnancy={data.pregnancy}
          cycles={data.cycles}
          onSave={async (body) => {
            await api.patchPregnancy(data.pregnancy!.id, body);
            reload();
          }}
        />
      ) : null}

      <SharePanel
        stableId={stableId}
        horseId={horseId}
        horseName={mare.horseName}
        clientName={mare.clientName}
        checks={data.checks}
        media={allMedia}
        pregnancy={data.pregnancy}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
      {walkOpen ? (
        <Walkthrough
          stableId={stableId}
          horseId={horseId}
          horseName={mare.horseName}
          onClose={() => setWalkOpen(false)}
          onSave={(findings) => {
            setDraft((current) => ({
              ...current,
              leftFollicleMm: findings.left_follicle_mm ?? current.leftFollicleMm,
              rightFollicleMm: findings.right_follicle_mm ?? current.rightFollicleMm,
              uterineEdemaGrade: findings.uterine_edema_grade ?? current.uterineEdemaGrade,
              pregnancyStatus: findings.pregnancy_status ?? current.pregnancyStatus,
              gestationalDays: findings.gestational_days ?? current.gestationalDays,
              vesicleSizeMm: findings.vesicle_size_mm ?? current.vesicleSizeMm,
              ovulationDetected: findings.ovulation_detected ?? current.ovulationDetected,
            }));
            setWalkOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function CheckFields({
  draft,
  setDraft,
  cycles,
}: {
  draft: CheckDraft;
  setDraft: (next: CheckDraft | ((current: CheckDraft) => CheckDraft)) => void;
  cycles: Cycle[];
}) {
  const set = (patch: Partial<CheckDraft>) => setDraft((current) => ({ ...current, ...patch }));
  return (
    <div className="rp-fields">
      <div className="rp-field">
        <label htmlFor="rp-check-type">Check type</label>
        <select id="rp-check-type" value={draft.checkType} onChange={(e) => set({ checkType: e.target.value as CheckType })}>
          {Object.entries(CHECK_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <div className="rp-field">
        <label htmlFor="rp-check-at">Checked at</label>
        <input id="rp-check-at" type="datetime-local" value={toLocalInput(draft.checkedAt)} onChange={(e) => set({ checkedAt: fromLocalInput(e.target.value) ?? new Date().toISOString() })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-cycle">Cycle</label>
        <select id="rp-cycle" value={draft.cycleId ?? ""} onChange={(e) => set({ cycleId: e.target.value || null })}>
          <option value="">No cycle</option>
          {cycles.map((cycle) => <option key={cycle.id} value={cycle.id}>{cycle.seasonYear} #{cycle.cycleNumber}</option>)}
        </select>
      </div>
      <div className="rp-field">
        <label htmlFor="rp-left">Left follicle (mm)</label>
        <input id="rp-left" inputMode="decimal" value={draft.leftFollicleMm ?? ""} onChange={(e) => set({ leftFollicleMm: numOrNull(e.target.value) })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-right">Right follicle (mm)</label>
        <input id="rp-right" inputMode="decimal" value={draft.rightFollicleMm ?? ""} onChange={(e) => set({ rightFollicleMm: numOrNull(e.target.value) })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-edema">Uterine edema (0–5)</label>
        <input id="rp-edema" inputMode="numeric" value={draft.uterineEdemaGrade ?? ""} onChange={(e) => set({ uterineEdemaGrade: intOrNull(e.target.value) })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-cervix">Cervix tone</label>
        <input id="rp-cervix" value={draft.cervixTone} onChange={(e) => set({ cervixTone: e.target.value })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-cl">CL present</label>
        <select id="rp-cl" value={boolSelect(draft.clPresent)} onChange={(e) => set({ clPresent: parseBool(e.target.value) })}>
          <option value="">Unknown</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      <div className="rp-field">
        <label htmlFor="rp-ov">Ovulation detected</label>
        <select id="rp-ov" value={boolSelect(draft.ovulationDetected)} onChange={(e) => set({ ovulationDetected: parseBool(e.target.value) })}>
          <option value="">Unknown</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      <div className="rp-field">
        <label htmlFor="rp-preg">Pregnancy status</label>
        <select id="rp-preg" value={draft.pregnancyStatus} onChange={(e) => set({ pregnancyStatus: e.target.value as PregnancyStatus })}>
          {Object.entries(PREG_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <div className="rp-field">
        <label htmlFor="rp-gest">Gestational days</label>
        <input id="rp-gest" inputMode="numeric" value={draft.gestationalDays ?? ""} onChange={(e) => set({ gestationalDays: intOrNull(e.target.value) })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-ves">Vesicle size (mm)</label>
        <input id="rp-ves" inputMode="decimal" value={draft.vesicleSizeMm ?? ""} onChange={(e) => set({ vesicleSizeMm: numOrNull(e.target.value) })} />
      </div>
      <div className="rp-field">
        <label htmlFor="rp-hb">Heartbeat</label>
        <select id="rp-hb" value={boolSelect(draft.heartbeatDetected)} onChange={(e) => set({ heartbeatDetected: parseBool(e.target.value) })}>
          <option value="">Unknown</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      <div className="rp-field is-wide">
        <label htmlFor="rp-tx">Treatment given</label>
        <input id="rp-tx" value={draft.treatmentGiven} onChange={(e) => set({ treatmentGiven: e.target.value })} />
      </div>
      <div className="rp-field is-wide">
        <label htmlFor="rp-notes">Notes</label>
        <textarea id="rp-notes" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </div>
      <ServiceFields
        id="rp-check"
        serviceMode={draft.serviceMode}
        providerName={draft.providerName}
        locationName={draft.locationName}
        onMode={(serviceMode) => set({ serviceMode })}
        onProvider={(providerName) => set({ providerName })}
        onLocation={(locationName) => set({ locationName })}
      />
    </div>
  );
}

function BreedDateFields({
  id,
  dates,
  onChange,
}: {
  id: string;
  dates: string[];
  onChange: (next: string[]) => void;
}) {
  const rows = dates.length ? dates : [""];
  return (
    <div className="rp-field is-wide">
      <span className="rp-label" id={`${id}-label`}>Breed date(s)</span>
      <div className="rp-breed-dates" role="group" aria-labelledby={`${id}-label`}>
        {rows.map((day, index) => (
          <div key={`${id}-${index}`} className="rp-breed-date">
            <input
              id={index === 0 ? id : `${id}-${index}`}
              type="date"
              aria-label={index === 0 ? "Breed date" : `Breed date ${index + 1}`}
              value={day}
              onChange={(e) => {
                const next = [...rows];
                next[index] = e.target.value;
                onChange(next);
              }}
            />
            {rows.length > 1 ? (
              <button
                type="button"
                className="rp-btn"
                onClick={() => onChange(rows.filter((_, item) => item !== index))}
              >
                Remove
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <button type="button" className="rp-btn" onClick={() => onChange([...rows, ""])}>
        Add breed date
      </button>
    </div>
  );
}

function MareProfile({
  mare,
  pregnancy,
  cycles,
  clients,
  onSave,
}: {
  mare: MareDetailData["mare"];
  pregnancy: Pregnancy | null;
  cycles: Cycle[];
  clients: ReturnType<typeof useBarnClients>;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const fallback = { pregnancy, cycles };
  const [role, setRole] = useState(mare.role);
  const [status, setStatus] = useState(mare.reproductiveStatus);
  const [ownership, setOwnership] = useState(mare.ownership);
  const [billingClientId, setBillingClientId] = useState(mare.billingClientId ?? "");
  const [clientName, setClientName] = useState(mare.clientName);
  const [serviceMode, setServiceMode] = useState<ServiceMode>(readServiceMode(mare.serviceMode));
  const [providerName, setProviderName] = useState(mare.providerName ?? "");
  const [locationName, setLocationName] = useState(mare.locationName ?? "");
  const [stallionId, setStallionId] = useState(mare.stallionId ?? pregnancy?.stallionId ?? "");
  const [stallionName, setStallionName] = useState(actualStallionName(mareInFoalTo(mare, fallback)));
  const [breedDates, setBreedDates] = useState<string[]>(mareBreedDates(mare, fallback));
  const [conceptionDate, setConceptionDate] = useState(mareConceptionDate(mare, fallback));
  const [expectedFoalingDate, setExpectedFoalingDate] = useState(mareExpectedFoalingDate(mare, fallback));
  const [expectedTouched, setExpectedTouched] = useState(Boolean(calendarDay(mare.expectedFoalingDate) || calendarDay(pregnancy?.expectedFoalingDate)));
  const [foaledAt, setFoaledAt] = useState(mareFoaledAt(mare, fallback));

  useEffect(() => {
    const nextFallback = { pregnancy, cycles };
    setRole(mare.role);
    setStatus(mare.reproductiveStatus);
    setOwnership(mare.ownership);
    setBillingClientId(mare.billingClientId ?? "");
    setClientName(mare.clientName);
    setServiceMode(readServiceMode(mare.serviceMode));
    setProviderName(mare.providerName ?? "");
    setLocationName(mare.locationName ?? "");
    setStallionId(mare.stallionId ?? pregnancy?.stallionId ?? "");
    setStallionName(actualStallionName(mareInFoalTo(mare, nextFallback)));
    setBreedDates(mareBreedDates(mare, nextFallback));
    setConceptionDate(mareConceptionDate(mare, nextFallback));
    setExpectedFoalingDate(mareExpectedFoalingDate(mare, nextFallback));
    setExpectedTouched(Boolean(calendarDay(mare.expectedFoalingDate) || calendarDay(pregnancy?.expectedFoalingDate)));
    setFoaledAt(mareFoaledAt(mare, nextFallback));
  }, [mare, pregnancy, cycles]);

  const inFoalFields = status === "in_foal" || status === "foal_watch";

  const syncExpected = (nextConception: string, nextBreedDates: string[], touched = expectedTouched) => {
    if (touched) return;
    const source = calendarDay(nextConception) || latestDay(nextBreedDates);
    setExpectedFoalingDate(expectedFoalingFrom(source));
  };

  return (
    <section className="rp-card gx-glass">
      <h2>Profile</h2>
      <div className="rp-fields">
        <div className="rp-field">
          <label htmlFor="rp-role">Role</label>
          <select id="rp-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            {Object.entries(ROLE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="rp-field">
          <label htmlFor="rp-status">Reproductive status</label>
          <select
            id="rp-status"
            value={status}
            onChange={(e) => {
              const next = e.target.value as ReproStatus;
              setStatus(next);
              if ((next === "in_foal" || next === "foal_watch") && !expectedFoalingDate) {
                syncExpected(conceptionDate, breedDates, false);
              }
            }}
          >
            {Object.entries(STATUS_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="rp-field">
          <label htmlFor="rp-own">Ownership</label>
          <select id="rp-own" value={ownership} onChange={(e) => setOwnership(e.target.value as "stable" | "client")}>
            <option value="stable">Stable</option>
            <option value="client">Client</option>
          </select>
        </div>
        {ownership === "client" ? (
          <BarnClientPicker
            id="rp-mare-client"
            clients={clients}
            billingClientId={billingClientId}
            clientName={clientName}
            onPick={(id, name) => {
              setBillingClientId(id);
              setClientName(name);
            }}
            onName={(name) => {
              setClientName(name);
              setBillingClientId("");
            }}
          />
        ) : null}
        <ServiceFields
          id="rp-mare"
          serviceMode={serviceMode}
          providerName={providerName}
          locationName={locationName}
          onMode={setServiceMode}
          onProvider={setProviderName}
          onLocation={setLocationName}
        />
        {inFoalFields ? (
          <>
            <StallionPicker
              id="rp-mare-sire"
              stallionId={stallionId}
              stallionName={stallionName}
              onChange={({ stallionId: nextId, stallionName: nextName }) => {
                setStallionId(nextId);
                setStallionName(nextName);
              }}
            />
            <BreedDateFields
              id="rp-mare-bred"
              dates={breedDates}
              onChange={(next) => {
                setBreedDates(next);
                if (!conceptionDate) setConceptionDate(latestDay(next));
                syncExpected(conceptionDate || latestDay(next), next);
              }}
            />
            <div className="rp-field">
              <label htmlFor="rp-mare-conc">Conception date</label>
              <input
                id="rp-mare-conc"
                type="date"
                value={conceptionDate}
                onChange={(e) => {
                  setConceptionDate(e.target.value);
                  syncExpected(e.target.value, breedDates);
                }}
              />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-mare-due">Expected foaling date</label>
              <input
                id="rp-mare-due"
                type="date"
                value={expectedFoalingDate}
                onChange={(e) => {
                  setExpectedTouched(true);
                  setExpectedFoalingDate(e.target.value);
                }}
              />
            </div>
          </>
        ) : null}
        {status === "foaled" ? (
          <div className="rp-field">
            <label htmlFor="rp-mare-foaled">Foaling date</label>
            <input id="rp-mare-foaled" type="date" value={foaledAt} onChange={(e) => setFoaledAt(e.target.value)} />
          </div>
        ) : null}
      </div>
      <button
        type="button"
        className="rp-btn is-primary"
        onClick={() => {
          const dates = cleanDays(breedDates);
          const conception = calendarDay(conceptionDate) || latestDay(dates);
          const due = calendarDay(expectedFoalingDate) || expectedFoalingFrom(conception);
          void onSave({
            role,
            reproductiveStatus: status,
            ownership,
            billingClientId: ownership === "client" ? billingClientId || null : null,
            clientName: ownership === "client" ? clientName : "",
            ...servicePayload({ serviceMode, providerName, locationName }),
            ...(inFoalFields
              ? {
                  inFoalTo: actualStallionName(stallionName) || null,
                  ...stallionPayload(stallionId, stallionName),
                  breedDates: dates,
                  conceptionDate: conception || null,
                  expectedFoalingDate: due || null,
                }
              : {}),
            ...(status === "foaled" ? { foaledAt: calendarDay(foaledAt) || todayDay() } : {}),
          });
        }}
      >
        Save mare profile
      </button>
    </section>
  );
}

function PregnancyCard({
  mare,
  pregnancy,
  cycles,
  onSave,
}: {
  mare: MareDetailData["mare"];
  pregnancy: Pregnancy;
  cycles: Cycle[];
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const fallback = { pregnancy, cycles };
  const stallion = actualStallionName(mareInFoalTo(mare, fallback) || pregnancy.stallionName);
  const breedDates = mareBreedDates(mare, fallback);
  const conception = mareConceptionDate(mare, fallback) || pregnancy.conceptionDate;
  const due = mareExpectedFoalingDate(mare, fallback) || pregnancy.expectedFoalingDate;
  const [editing, setEditing] = useState(false);
  const [stallionId, setStallionId] = useState(mare.stallionId ?? pregnancy.stallionId ?? "");
  const [stallionName, setStallionName] = useState(actualStallionName(stallion));
  const [dates, setDates] = useState<string[]>(breedDates);
  const [conceptionDate, setConceptionDate] = useState(calendarDay(conception));
  const [expectedFoalingDate, setExpectedFoalingDate] = useState(calendarDay(due));
  const [expectedTouched, setExpectedTouched] = useState(Boolean(calendarDay(due)));

  useEffect(() => {
    setStallionId(mare.stallionId ?? pregnancy.stallionId ?? "");
    setStallionName(actualStallionName(mareInFoalTo(mare, { pregnancy, cycles }) || pregnancy.stallionName));
    setDates(mareBreedDates(mare, { pregnancy, cycles }));
    setConceptionDate(calendarDay(mareConceptionDate(mare, { pregnancy, cycles }) || pregnancy.conceptionDate));
    setExpectedFoalingDate(calendarDay(mareExpectedFoalingDate(mare, { pregnancy, cycles }) || pregnancy.expectedFoalingDate));
  }, [mare, pregnancy, cycles]);

  return (
    <section className="rp-card gx-glass">
      <div className="rp-actions">
        <h2>Current pregnancy</h2>
        <button type="button" className="rp-btn" onClick={() => setEditing((open) => !open)}>
          {editing ? "Close" : "Edit"}
        </button>
      </div>
      <p>{stallion ? `In foal to ${stallion}` : "Stallion not set yet"}</p>
      <p className="rp-muted">Breed date(s) {breedDates.length ? formatDays(breedDates) : "—"}</p>
      <p className="rp-muted">Conception date {formatDay(conception) || showDay(conception)}</p>
      <p>Expected foaling {formatDay(due) || showDay(due)} · Foal watch {showDay(pregnancy.foalWatchStartDate)}</p>
      {editing ? (
        <div className="rp-fields">
          <StallionPicker
            id="rp-preg-edit-sire"
            stallionId={stallionId}
            stallionName={stallionName}
            onChange={({ stallionId: nextId, stallionName: nextName }) => {
              setStallionId(nextId);
              setStallionName(nextName);
            }}
          />
          <BreedDateFields
            id="rp-preg-edit-bred"
            dates={dates}
            onChange={(next) => {
              setDates(next);
              if (!conceptionDate) setConceptionDate(latestDay(next));
              if (!expectedTouched) setExpectedFoalingDate(expectedFoalingFrom(conceptionDate || latestDay(next)));
            }}
          />
          <div className="rp-field">
            <label htmlFor="rp-preg-edit-conc">Conception date</label>
            <input
              id="rp-preg-edit-conc"
              type="date"
              value={conceptionDate}
              onChange={(e) => {
                setConceptionDate(e.target.value);
                if (!expectedTouched) setExpectedFoalingDate(expectedFoalingFrom(e.target.value || latestDay(dates)));
              }}
            />
          </div>
          <div className="rp-field">
            <label htmlFor="rp-preg-edit-due">Expected foaling date</label>
            <input
              id="rp-preg-edit-due"
              type="date"
              value={expectedFoalingDate}
              onChange={(e) => {
                setExpectedTouched(true);
                setExpectedFoalingDate(e.target.value);
              }}
            />
          </div>
          <button
            type="button"
            className="rp-btn is-primary"
            onClick={() => {
              const nextDates = cleanDays(dates);
              const nextConception = calendarDay(conceptionDate) || latestDay(nextDates);
              const nextDue = calendarDay(expectedFoalingDate) || expectedFoalingFrom(nextConception);
              void onSave({
                ...stallionPayload(stallionId, stallionName),
                breedDates: nextDates,
                conceptionDate: nextConception || null,
                expectedFoalingDate: nextDue || null,
              }).then(() => setEditing(false));
            }}
          >
            Save pregnancy
          </button>
        </div>
      ) : null}
      <Link className="rp-btn" to={`/workspace/reproduction?tab=foaling&pregnancy=${pregnancy.id}`}>View foaling details</Link>
    </section>
  );
}

function CycleEditor({
  horseId,
  cycles,
  onSave,
  onCancel,
}: {
  horseId: string;
  cycles: Cycle[];
  onSave: (body: Record<string, unknown>, id?: string) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Cycle | null>(null);
  const [seasonYear, setSeasonYear] = useState(String(new Date().getFullYear()));
  const [breedingMethod, setBreedingMethod] = useState<BreedingMethod>("cooled_ai");
  const [stallionId, setStallionId] = useState("");
  const [stallionName, setStallionName] = useState("");
  const [stallionFarm, setStallionFarm] = useState("");
  const [stallionContact, setStallionContact] = useState("");
  const [breedingDates, setBreedingDates] = useState("");
  const [inductionAgent, setInductionAgent] = useState<InductionAgent>("none");
  const [inductionAt, setInductionAt] = useState("");
  const [ovulationAt, setOvulationAt] = useState("");
  const [notes, setNotes] = useState("");
  const [serviceMode, setServiceMode] = useState<ServiceMode>("in_house");
  const [providerName, setProviderName] = useState("");
  const [locationName, setLocationName] = useState("");

  const start = (cycle?: Cycle) => {
    setEditing(cycle ?? null);
    setSeasonYear(String(cycle?.seasonYear ?? new Date().getFullYear()));
    setBreedingMethod(cycle?.breedingMethod ?? "cooled_ai");
    setStallionId(cycle?.stallionId ?? "");
    setStallionName(actualStallionName(cycle?.stallionName));
    setStallionFarm(cycle?.stallionFarm ?? "");
    setStallionContact(cycle?.stallionContact ?? "");
    setBreedingDates((cycle?.breedingDates ?? []).join(", "));
    setInductionAgent(cycle?.inductionAgent ?? "none");
    setInductionAt(toLocalInput(cycle?.inductionAt));
    setOvulationAt(toLocalInput(cycle?.ovulationAt));
    setNotes(cycle?.notes ?? "");
    setServiceMode(readServiceMode(cycle?.serviceMode));
    setProviderName(cycle?.providerName ?? "");
    setLocationName(cycle?.locationName ?? "");
    setOpen(true);
  };

  return (
    <section className="rp-card gx-glass">
      <div className="rp-actions">
        <h2>Breeding cycles</h2>
        <button type="button" className="rp-btn is-primary" onClick={() => start()}>New cycle</button>
      </div>
      <ul className="rp-list">
        {cycles.map((cycle) => (
          <li key={cycle.id} className="rp-row">
            <div>
              <strong>{cycle.seasonYear} · Cycle {cycle.cycleNumber}</strong>
              <p className="rp-muted">
                {METHOD_LABEL[cycle.breedingMethod]} · {actualStallionName(cycle.stallionName) || "Stallion not set"} · {CYCLE_LABEL[cycle.status]}
                {cycle.breedingDates?.length ? ` · Bred ${formatDays(cycle.breedingDates)}` : ""}
              </p>
              <ServicePills serviceMode={cycle.serviceMode} providerName={cycle.providerName} locationName={cycle.locationName} />
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn" onClick={() => start(cycle)}>Edit</button>
              {cycle.status !== "cancelled" ? <button type="button" className="rp-btn" onClick={() => void onCancel(cycle.id)}>Cancel</button> : null}
            </div>
          </li>
        ))}
      </ul>
      {open ? (
        <ReproSheet title={editing ? "Edit cycle" : "New cycle"} onClose={() => setOpen(false)} wide>
        <div className="rp-form">
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-year">Season year</label>
              <input id="rp-year" value={seasonYear} onChange={(e) => setSeasonYear(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-bm">Breeding method</label>
              <select id="rp-bm" value={breedingMethod} onChange={(e) => setBreedingMethod(e.target.value as BreedingMethod)}>
                {METHOD_ORDER.map((id) => <option key={id} value={id}>{METHOD_LABEL[id]}</option>)}
              </select>
            </div>
            <StallionPicker
              id="rp-sname"
              stallionId={stallionId}
              stallionName={stallionName}
              onChange={({ stallionId: nextId, stallionName: nextName, farm }) => {
                setStallionId(nextId);
                setStallionName(nextName);
                if (farm) setStallionFarm(farm);
              }}
            />
            <div className="rp-field">
              <label htmlFor="rp-sfarm">Stallion farm</label>
              <input id="rp-sfarm" value={stallionFarm} onChange={(e) => setStallionFarm(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-scontact">Stallion contact</label>
              <input id="rp-scontact" value={stallionContact} onChange={(e) => setStallionContact(e.target.value)} />
            </div>
            <div className="rp-field is-wide">
              <label htmlFor="rp-bd">Breeding dates (YYYY-MM-DD, comma separated)</label>
              <input id="rp-bd" value={breedingDates} onChange={(e) => setBreedingDates(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-ind">Induction</label>
              <select id="rp-ind" value={inductionAgent} onChange={(e) => setInductionAgent(e.target.value as InductionAgent)}>
                {Object.entries(INDUCTION_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-ind-at">Induction time</label>
              <input id="rp-ind-at" type="datetime-local" value={inductionAt} onChange={(e) => setInductionAt(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-ov-at">Ovulation time</label>
              <input id="rp-ov-at" type="datetime-local" value={ovulationAt} onChange={(e) => setOvulationAt(e.target.value)} />
            </div>
            <div className="rp-field is-wide">
              <label htmlFor="rp-cnotes">Notes</label>
              <textarea id="rp-cnotes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <ServiceFields
              id="rp-cycle"
              serviceMode={serviceMode}
              providerName={providerName}
              locationName={locationName}
              onMode={setServiceMode}
              onProvider={setProviderName}
              onLocation={setLocationName}
            />
          </div>
          <div className="rp-actions">
            <button
              type="button"
              className="rp-btn is-primary"
              onClick={() =>
                void onSave(
                  {
                    memberHorseId: horseId,
                    seasonYear: Number(seasonYear),
                    breedingMethod,
                    ...stallionPayload(stallionId, stallionName),
                    stallionFarm,
                    stallionContact,
                    breedingDates: breedingDates.split(",").map((item) => item.trim()).filter(Boolean),
                    inductionAgent,
                    inductionAt: fromLocalInput(inductionAt),
                    ovulationAt: fromLocalInput(ovulationAt),
                    notes,
                    ...servicePayload({ serviceMode, providerName, locationName }),
                  },
                  editing?.id,
                ).then(() => setOpen(false))
              }
            >
              Save cycle
            </button>
            <button type="button" className="rp-btn" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
        </ReproSheet>
      ) : null}
    </section>
  );
}
