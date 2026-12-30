import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useBarnInventory } from "../barnInventory";
import { pregnancyDeleteOn, useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import { zoneDateInput } from "../appTime";
import { useReproApi } from "./api";
import { breedingCalendarEvents, foalingCalendarEvents, foalingMasterSchedule, type FoalingScheduleRow, type ReproCalEvent } from "./calendarEvents";
import { expectedFoalingFrom, formatDay, mareCardSummary } from "./dates";
import { ApiError } from "../api";
import { isSchemaPending, reproError } from "./errors";
import { fromLocalInput, gestationProgress, intOrNull, moneyCents, numOrNull, showDay, showWhen, todayDay } from "./format";
import FoalingBilling from "./FoalingBilling";
import FoalingCalendar from "./FoalingCalendar";
import ReproCalendar from "./ReproCalendar";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import MareProfileDrawer, { type MareDrawerTarget } from "./MareProfileDrawer";
import { MarePhotosProvider, useMarePhotos } from "./MarePhotos";
import MareThumb from "./MareThumb";
import { displayMareId, recipForPregnancy, recipForReminder } from "./recipLabel";
import { recipSubjectId } from "./marePhotoStore";
import LinkMyHorsesPicker from "../inventory/LinkMyHorsesPicker";
import { enrollableMares } from "./enrollMares";
import {
  ALERT_LABEL,
  ET_OUTCOME_LABEL,
  PREGNANCY_STATE_LABEL,
  RECIP_LABEL,
  REMINDER_LABEL,
  REMINDER_STATUS_LABEL,
  ROLE_LABEL,
  STATUS_LABEL,
  TRANSFER_LABEL,
} from "./labels";
import FrozenEmbryos from "./FrozenEmbryos";
import IcsiSessions from "./IcsiSessions";
import StallionPicker from "./StallionPicker";
import { actualStallionName, stallionPayload } from "./stallionName";
import SchemaNotice from "./SchemaNotice";
import Walkthrough from "./Walkthrough";
import BarnClientPicker, { useBarnClients } from "./BarnClientPicker";
import AddClientMare from "./AddClientMare";
import BriefNotice from "../components/ui/BriefNotice";
import ReproSheet from "./ReproSheet";
import PregnancyCardMenu from "./PregnancyCardMenu";
import {
  canDeletePregnancy,
  duplicatePregnancyId,
  isDuplicatePregnancy,
  newPregnancyIdempotencyKey,
  uniquePregnancies,
} from "./pregnancyRecords";
import { enrollExistingMareBody, marePickerLabel, unenrolledInventoryMares } from "./clientMare";
import { ServiceFields, ServicePills } from "./ServiceMode";
import { matchesServiceFilter, servicePayload, withServiceFields } from "./service";
import type {
  AlertLevel,
  Check,
  Cycle,
  EmbryoTransfer,
  EtOutcome,
  Foaling,
  FrozenEmbryo,
  IcsiSession,
  Mare,
  MareRole,
  Overview,
  Pregnancy,
  RecipStatus,
  Reminder,
  ReminderStatus,
  ReproStatus,
  ServiceMode,
  TransferType,
  WatchLog,
} from "./types";
import "./reproduction.css";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "mares", label: "Mares" },
  { id: "reminders", label: "Reminders" },
  { id: "foaling", label: "Foaling" },
  { id: "foaling-billing", label: "Foaling Billing" },
  { id: "et-recips", label: "ET & Recips" },
  { id: "icsi", label: "ICSI Sessions" },
  { id: "frozen", label: "Frozen Embryos" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function ReproductionPage() {
  const flags = useFeatures();
  const { active } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab");
  const tab = (
    rawTab === "et" || rawTab === "recips"
      ? "et-recips"
      : TABS.some((item) => item.id === rawTab)
        ? rawTab
        : "overview"
  ) as TabId;
  const etView = rawTab === "recips" || params.get("view") === "recips" ? "recips" : "transfers";
  const boardView = params.get("view") === "calendar" ? "calendar" : "list";
  const stableId = active?.id ?? "";
  const api = useReproApi(stableId);
  const barn = useBarnInventory();
  const [schema, setSchema] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [mares, setMares] = useState<Mare[]>([]);
  const [recips, setRecips] = useState<Mare[]>([]);
  const [ets, setEts] = useState<EmbryoTransfer[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [pregnancies, setPregnancies] = useState<Pregnancy[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [frozen, setFrozen] = useState<FrozenEmbryo[]>([]);
  const [icsi, setIcsi] = useState<IcsiSession[]>([]);
  const [icsiError, setIcsiError] = useState("");
  const [icsiSchemaPending, setIcsiSchemaPending] = useState(false);
  const [icsiLoading, setIcsiLoading] = useState(true);
  const clients = useBarnClients(stableId);
  const canManage = active?.role === "owner" || active?.role === "manager";
  const [walkOpen, setWalkOpen] = useState(false);
  const [enrollNotice, setEnrollNotice] = useState("");
  const navigate = useNavigate();
  const enrolledMares = mares.filter((mare) => mare.reproductiveStatus !== "archived");
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const mare of mares) map.set(mare.memberHorseId, mare.horseName);
    for (const mare of recips) map.set(mare.memberHorseId, mare.horseName);
    for (const horse of barn.items ?? []) map.set(horse.id, horse.horseName);
    return map;
  }, [mares, recips, barn.items]);
  const [drawer, setDrawer] = useState<MareDrawerTarget | null>(null);
  const openMare = (horseId: string, recip?: MareDrawerTarget["recip"]) => setDrawer({ horseId, recip });
  const today = zoneDateInput();
  const breedingEvents = useMemo(
    () => breedingCalendarEvents({ mares, recips, cycles, checks, reminders, embryoTransfers: ets }),
    [mares, recips, cycles, checks, reminders, ets],
  );
  const foalingEvents = useMemo(
    () => foalingCalendarEvents({ mares, pregnancies, reminders, today }),
    [mares, pregnancies, reminders, today],
  );
  const foalingSchedule = useMemo(
    () => foalingMasterSchedule({ mares, pregnancies, today }),
    [mares, pregnancies, today],
  );
  const setBoardView = (next: "list" | "calendar") => {
    const nextParams: Record<string, string> = { tab };
    if (next === "calendar") nextParams.view = "calendar";
    if (tab === "foaling" && params.get("pregnancy")) nextParams.pregnancy = params.get("pregnancy") ?? "";
    setParams(nextParams);
  };

  const load = () => {
    if (!stableId || !flags.reproduction) return Promise.resolve();
    setError("");
    setLoaded(false);
    setIcsiLoading(true);
    return Promise.all([
      api.overview(),
      api.mares(),
      api.recips(),
      api.embryoTransfers(),
      api.reminders(),
      api.pregnancies(),
      api.cycles().catch(() => ({ cycles: [] as Cycle[] })),
      api.checks().catch(() => ({ checks: [] as Check[] })),
      api.frozenEmbryos().catch(() => ({ items: [] as FrozenEmbryo[] })),
      api.icsiSessions().then(
        (body) => ({ body, error: null as unknown }),
        (reason: unknown) => ({ body: { sessions: [] as IcsiSession[] }, error: reason }),
      ),
    ])
      .then(([ov, mareBody, recipBody, etBody, remBody, pregBody, cycleBody, checkBody, frozenBody, icsiBody]) => {
        setSchema(false);
        setOverview(ov);
        setMares((mareBody.mares ?? []).map((mare) => withServiceFields(mare as unknown as Record<string, unknown>) as Mare));
        setRecips((recipBody.recips ?? []).map((mare) => withServiceFields(mare as unknown as Record<string, unknown>) as Mare));
        setEts((etBody.embryoTransfers ?? []).map((et) => withServiceFields(et as unknown as Record<string, unknown>) as EmbryoTransfer));
        setReminders(remBody.reminders ?? []);
        setPregnancies(uniquePregnancies(pregBody.pregnancies ?? []));
        setCycles(cycleBody.cycles ?? []);
        setChecks(checkBody.checks ?? []);
        setFrozen(frozenBody.items ?? []);
        setIcsi(icsiBody.body.sessions ?? []);
        if (icsiBody.error) {
          // Keep the API's own words for schema_pending ("Reproduction records are not on this database yet").
          const apiWords = icsiBody.error instanceof ApiError ? icsiBody.error.message : "";
          setIcsiError(
            isSchemaPending(icsiBody.error) && apiWords
              ? apiWords
              : reproError(icsiBody.error, "ICSI sessions couldn't be loaded just now."),
          );
          setIcsiSchemaPending(isSchemaPending(icsiBody.error));
        } else {
          setIcsiError("");
          setIcsiSchemaPending(false);
        }
        setIcsiLoading(false);
        setLoaded(true);
      })
      .catch((reason) => {
        setIcsiLoading(false);
        setLoaded(false);
        if (isSchemaPending(reason)) setSchema(true);
        else setError(reproError(reason));
      });
  };

  useEffect(() => {
    load();
  }, [stableId, flags.reproduction, api]);

  useEffect(() => {
    if (enrolledMares.length > 0) setEnrollNotice("");
  }, [enrolledMares.length]);

  useEffect(() => {
    if (tab !== "mares" || !enrollNotice) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("rp-enroll")?.scrollIntoView({ behavior: "smooth", block: "start" });
      const field = document.getElementById("rp-enroll-horse");
      if (field instanceof HTMLElement) field.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab, enrollNotice]);

  if (!flags.reproduction) {
    return (
      <section className="rp-alert" role="status">
        <h1>Reproduction</h1>
        <p>Reproduction and foaling management is not turned on for this barn yet.</p>
        <Link className="rp-btn" to="/workspace">Workspace overview</Link>
      </section>
    );
  }

  return (
    <MarePhotosProvider
      stableId={stableId}
      mares={mares}
      recips={recips}
      barn={barn.items ?? []}
      apiPatchMare={(horseId, body) => api.patchMare(horseId, body)}
      onBarnReload={() => barn.reload()}
    >
    <div className="rp-page">
      <header className="rp-head gx-glass">
        <div>
          <p className="rp-kicker">{active?.name ?? "Stable"} · Reproduction</p>
          <h1>Reproduction & foaling</h1>
          <p>In-house ranch breeding plus outsourced ICSI and embryo transfer. Track donors and recips at the ranch or offsite, then freeze lab embryos into inventory.</p>
        </div>
      </header>
      <nav className="rp-tabs" aria-label="Reproduction views">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`rp-tab${tab === item.id ? " is-on" : ""}`}
            onClick={() => setParams({ tab: item.id })}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {schema ? <SchemaNotice /> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!schema && loaded && !error && enrolledMares.length === 0 && (tab === "overview" || tab === "reminders") ? (
        <section className="rp-card gx-glass" aria-labelledby="rp-empty-mares">
          <h2 id="rp-empty-mares">Start with a mare</h2>
          <p className="rp-muted">Enroll a mare to log checks, foaling dates, and reminders.</p>
          <button
            type="button"
            className="rp-btn is-primary"
            onClick={() => {
              setEnrollNotice("Enroll a mare to continue.");
              setParams({ tab: "mares" });
            }}
          >
            Enroll mare
          </button>
        </section>
      ) : null}
      {!schema && loaded && tab === "overview" && enrolledMares.length > 0 ? (() => {
        const upcoming = [...breedingEvents, ...foalingEvents]
          .filter((event) => event.day >= today && event.kind !== "reminder_10" && event.kind !== "reminder_3")
          .sort((left, right) => left.day.localeCompare(right.day) || left.mareName.localeCompare(right.mareName))
          .slice(0, 8);
        if (!upcoming.length) return null;
        return (
          <section className="rp-card gx-glass" aria-labelledby="rp-combined-cal">
            <h2 id="rp-combined-cal">Breeding and foaling</h2>
            <ul className="rp-list">
              {upcoming.map((event) => (
                <li key={event.id}>
                  <button type="button" className="rp-mare-name" onClick={() => openMare(event.mareId)}>
                    {formatDay(event.day)} · {event.mareName} · {event.kind === "live_foaling" ? "Foaling date" : event.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })() : null}
      {!schema && tab === "overview" && !(loaded && !error && enrolledMares.length === 0) ? (
        <OverviewView
          overview={overview}
          names={names}
          onCheck={() => {
            const first = enrolledMares[0];
            if (first) navigate(`/workspace/reproduction/mares/${first.memberHorseId}?check=1`);
            else {
              setEnrollNotice("Enroll a mare first to log a mare check.");
              setParams({ tab: "mares" });
            }
          }}
          onWalk={() => setWalkOpen(true)}
          onShare={() => {
            if (enrolledMares.length === 0) {
              setEnrollNotice("Enroll a mare first to share a client pregnancy report.");
              setParams({ tab: "mares" });
              return;
            }
            setParams({ tab: "mares" });
          }}
        />
      ) : null}
      {!schema && tab === "mares" ? (
        <MaresView
          mares={mares}
          pregnancies={pregnancies}
          cycles={cycles}
          barn={barn.items ?? []}
          clients={clients}
          canManage={canManage}
          stableName={active?.name ?? ""}
          api={api}
          notice={enrollNotice}
          boardView={boardView}
          breedingEvents={breedingEvents}
          today={today}
          onBoardView={setBoardView}
          onViewMare={openMare}
          onDismissNotice={() => setEnrollNotice("")}
          onReloadBarn={() => barn.reload()}
          onReload={() => {
            setEnrollNotice("");
            load();
          }}
          onEnroll={async (body) => {
            await api.enroll(body);
            setEnrollNotice("");
            load();
          }}
        />
      ) : null}
      {!schema && tab === "et-recips" ? (
        <>
          <div className="rp-tabs" aria-label="Embryo transfer views">
            <button type="button" className={`rp-tab${etView === "transfers" ? " is-on" : ""}`} onClick={() => setParams({ tab: "et-recips", view: "transfers" })}>Transfers</button>
            <button type="button" className={`rp-tab${etView === "recips" ? " is-on" : ""}`} onClick={() => setParams({ tab: "et-recips", view: "recips" })}>Recip pool</button>
          </div>
          {etView === "recips" ? <RecipView recips={recips} names={names} ets={ets} onViewMare={openMare} /> : (
            <EtView
              ets={ets}
              mares={mares}
              names={names}
              staff={active?.role === "owner" || active?.role === "manager"}
              onSave={async (body, id) => {
                if (id) await api.patchEt(id, body);
                else await api.createEt(body);
                load();
              }}
              onBill={async (et) => {
                await api.charge({ memberHorseId: et.donorHorseId, presetId: "et_transfer", embryoTransferId: et.id });
                load();
              }}
            />
          )}
        </>
      ) : null}
      {!schema && tab === "icsi" ? (
        <IcsiSessions
          sessions={icsi}
          loadError={icsiError}
          schemaPending={icsiSchemaPending}
          loading={icsiLoading}
          onRetry={() => load()}
          mares={mares}
          clients={clients}
          onSave={async (body, id) => {
            if (id) await api.patchIcsiSession(id, body);
            else await api.createIcsiSession(body);
            load();
          }}
          onDelete={async (id) => {
            await api.deleteIcsiSession(id);
            load();
          }}
          onFreeze={async (id, body) => {
            await api.freezeIcsiSession(id, body);
            load();
          }}
        />
      ) : null}
      {!schema && tab === "frozen" ? (
        <FrozenEmbryos
          items={frozen}
          mares={mares}
          recips={recips}
          inStorageCount={overview?.frozenEmbryosInStorage ?? frozen.filter((item) => item.status === "in_storage").length}
          onSave={async (body, id) => {
            if (id) await api.patchFrozenEmbryo(id, body);
            else await api.createFrozenEmbryo(body);
            load();
          }}
          onTransfer={async (id, body) => {
            await api.transferFrozenEmbryo(id, body);
            load();
          }}
        />
      ) : null}
      {!schema && tab === "reminders" ? (
        <RemindersView
          reminders={reminders}
          mares={mares}
          recips={recips}
          pregnancies={pregnancies}
          ets={ets}
          names={names}
          onViewMare={openMare}
          onCreate={async (body) => {
            await api.createReminder(body);
            load();
          }}
          onComplete={async (id) => {
            await api.completeReminder(id);
            load();
          }}
          onDismiss={async (id) => {
            await api.dismissReminder(id);
            load();
          }}
        />
      ) : null}
      {!schema && tab === "foaling-billing" ? (
        <FoalingBilling
          stableId={stableId}
          staff={active?.role === "owner" || active?.role === "manager"}
          mares={mares}
          barn={barn.items ?? []}
        />
      ) : null}
      {!schema && tab === "foaling" ? (
        <FoalingView
          pregnancies={pregnancies}
          names={names}
          mares={mares}
          recips={recips}
          reminders={reminders}
          ets={ets}
          barn={barn.items ?? []}
          clients={clients}
          canManage={canManage}
          deleteEnabled={pregnancyDeleteOn(flags)}
          barnRole={active?.role ?? ""}
          stableName={active?.name ?? ""}
          selectedId={params.get("pregnancy")}
          api={api}
          staff={canManage}
          onReloadBarn={() => barn.reload()}
          boardView={boardView}
          foalingEvents={foalingEvents}
          foalingSchedule={foalingSchedule}
          today={today}
          onBoardView={setBoardView}
          onViewMare={openMare}
          onReload={load}
          onPregnancies={(next) => setPregnancies((current) => uniquePregnancies(next(current)))}
        />
      ) : null}
      {walkOpen ? (
        <Walkthrough
          stableId={stableId}
          onClose={() => setWalkOpen(false)}
          onSave={() => {
            setWalkOpen(false);
            navigate("/workspace/reproduction?tab=mares");
          }}
        />
      ) : null}
      {drawer ? (
        <MareProfileDrawer
          target={drawer}
          mare={mares.find((item) => item.memberHorseId === drawer.horseId) ?? recips.find((item) => item.memberHorseId === drawer.horseId) ?? null}
          onClose={() => setDrawer(null)}
        />
      ) : null}
    </div>
    </MarePhotosProvider>
  );
}

function OverviewView({
  overview,
  names,
  onCheck,
  onWalk,
  onShare,
}: {
  overview: Overview | null;
  names: Map<string, string>;
  onCheck: () => void;
  onWalk: () => void;
  onShare: () => void;
}) {
  const reminders = overview?.upcomingReminders ?? [];
  return (
    <>
      <section className="rp-quick" aria-label="Quick actions">
        <button type="button" className="rp-btn is-primary" onClick={onCheck}>Log Mare Check</button>
        <button type="button" className="rp-btn" onClick={onWalk}>Live Ultrasound AI</button>
        <button type="button" className="rp-btn" onClick={onShare}>Share Client Update</button>
      </section>
      <section className="rp-kpis" aria-label="Reproduction at a glance">
        <article className="rp-kpi gx-glass"><span>Active mares</span><strong>{overview?.activeMares ?? "…"}</strong></article>
        <article className="rp-kpi gx-glass"><span>Checks due</span><strong>{overview?.maresDueForCheckToday ?? "…"}</strong></article>
        <article className="rp-kpi gx-glass"><span>In foal</span><strong>{overview?.inFoalCount ?? "…"}</strong></article>
        <article className="rp-kpi gx-glass"><span>Foal watch</span><strong>{overview?.foalWatchCount ?? "…"}</strong></article>
        <article className="rp-kpi gx-glass"><span>Frozen embryos</span><strong>{overview?.frozenEmbryosInStorage ?? "…"}</strong></article>
        <article className="rp-kpi gx-glass"><span>Open recips</span><strong>{overview?.openSyncedRecips ?? "…"}</strong></article>
      </section>
      <section className="rp-card gx-glass">
        <h2>Urgent windows</h2>
        {reminders.length === 0 ? <p className="rp-muted">No pending reminders.</p> : (
          <ul className="rp-list">
            {reminders.slice(0, 8).map((item) => (
              <li key={item.id} className="rp-row">
                <div>
                  <strong>{item.title}</strong>
                  <p className="rp-muted">{names.get(item.memberHorseId) ?? "Mare"} · {showWhen(item.dueAt)} · {REMINDER_LABEL[item.reminderType]}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function BoardToggle({
  view,
  calendarLabel,
  onView,
}: {
  view: "list" | "calendar";
  calendarLabel: string;
  onView: (view: "list" | "calendar") => void;
}) {
  return (
    <div className="rp-seg rp-view-toggle" role="tablist" aria-label={`${calendarLabel} views`}>
      <button type="button" role="tab" aria-selected={view === "list"} className={view === "list" ? "is-on" : ""} onClick={() => onView("list")}>
        List
      </button>
      <button type="button" role="tab" aria-selected={view === "calendar"} className={view === "calendar" ? "is-on" : ""} onClick={() => onView("calendar")}>
        Calendar
      </button>
    </div>
  );
}

function MaresView({
  mares,
  pregnancies,
  cycles,
  barn,
  clients,
  canManage,
  stableName,
  api,
  notice,
  boardView,
  breedingEvents,
  today,
  onBoardView,
  onViewMare,
  onDismissNotice,
  onReloadBarn,
  onReload,
  onEnroll,
}: {
  mares: Mare[];
  pregnancies: Pregnancy[];
  cycles: Cycle[];
  barn: { id: string; horseName: string; sex: string; status?: string; ownership?: string; clientName?: string; billingClientId?: string | null }[];
  clients: ReturnType<typeof useBarnClients>;
  canManage: boolean;
  stableName: string;
  api: ReturnType<typeof useReproApi>;
  notice: string;
  boardView: "list" | "calendar";
  breedingEvents: ReproCalEvent[];
  today: string;
  onBoardView: (view: "list" | "calendar") => void;
  onViewMare: (horseId: string) => void;
  onDismissNotice: () => void;
  onReloadBarn: () => void;
  onReload: () => void;
  onEnroll: (body: Record<string, unknown>) => Promise<void>;
}) {
  const photos = useMarePhotos();
  const [ownership, setOwnership] = useState("all");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [service, setService] = useState("all");
  const [horseId, setHorseId] = useState("");
  const [enrollRole, setEnrollRole] = useState<MareRole>("broodmare");
  const [enrollOwnership, setEnrollOwnership] = useState<"stable" | "client">("stable");
  const [billingClientId, setBillingClientId] = useState("");
  const [clientName, setClientName] = useState("");
  const [serviceMode, setServiceMode] = useState<ServiceMode>("in_house");
  const [providerName, setProviderName] = useState("");
  const [locationName, setLocationName] = useState("At Ranch");
  const [showAllMares, setShowAllMares] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkNotice, setLinkNotice] = useState("");
  const [addingClient, setAddingClient] = useState(false);
  const [createdHorseId, setCreatedHorseId] = useState("");
  const enrolled = new Set(mares.map((mare) => mare.memberHorseId));
  const candidates = enrollableMares(barn, enrolled, showAllMares);
  const shown = mares.filter((mare) => {
    if (mare.reproductiveStatus === "archived") return false;
    if (ownership !== "all" && mare.ownership !== ownership) return false;
    if (role !== "all" && mare.role !== role) return false;
    if (status !== "all" && mare.reproductiveStatus !== status) return false;
    if (!matchesServiceFilter(mare.serviceMode, service)) return false;
    return true;
  });
  return (
    <>
      <BoardToggle view={boardView} calendarLabel="Breeding Calendar" onView={onBoardView} />
      {boardView === "calendar" ? <ReproCalendar kind="breeding" events={breedingEvents} today={today} onViewMare={onViewMare} /> : (
      <>
      {notice ? (
        <section className="rp-alert rp-enroll-notice" role="status">
          <p>{notice}</p>
          <button type="button" className="rp-btn" onClick={onDismissNotice}>Dismiss</button>
        </section>
      ) : null}
      <section className="rp-card gx-glass" id="rp-enroll">
        <h2>Enroll a mare</h2>
        <div className="rp-fields">
          <div className="rp-field is-wide">
            <label htmlFor="rp-enroll-horse">Horse from inventory</label>
            <select
              id="rp-enroll-horse"
              value={candidates.some((horse) => horse.id === horseId) ? horseId : ""}
              onChange={(e) => {
                const id = e.target.value;
                setHorseId(id);
                const horse = barn.find((item) => item.id === id);
                const nextOwnership = horse?.ownership === "client" ? "client" : "stable";
                setEnrollOwnership(nextOwnership);
                setClientName(horse?.clientName ?? "");
                setBillingClientId(horse?.billingClientId ?? "");
              }}
            >
              <option value="">Choose a mare</option>
              {candidates.map((horse) => (
                <option key={horse.id} value={horse.id}>
                  {marePickerLabel(horse.horseName, horse.ownership, horse.clientName)}
                </option>
              ))}
            </select>
            <div className="rp-enroll-extra">
              <label className="rp-enroll-all">
                <input
                  type="checkbox"
                  checked={showAllMares}
                  onChange={(event) => {
                    setShowAllMares(event.target.checked);
                    setHorseId("");
                  }}
                />
                Show all mares
              </label>
              <button type="button" className="rp-link-horses" onClick={() => setLinking(true)}>
                Link from My horses
              </button>
              {canManage ? (
                <button type="button" className="rp-link-horses" onClick={() => setAddingClient((open) => !open)}>
                  Add a client mare
                </button>
              ) : null}
            </div>
            {canManage && addingClient ? (
              <AddClientMare
                id="rp-enroll-new"
                clients={clients}
                stableName={stableName}
                api={api}
                createdHorseId={createdHorseId}
                onCreated={(id) => {
                  setCreatedHorseId(id);
                  onReloadBarn();
                }}
                onSaved={() => {
                  setCreatedHorseId("");
                  setAddingClient(false);
                  onReloadBarn();
                  onReload();
                }}
                onCancel={() => setAddingClient(false)}
              />
            ) : null}
            {!candidates.length ? (
              <p className="rp-muted">
                {showAllMares
                  ? canManage
                    ? "No mares in this inventory are ready to enroll. Add a client mare, or link one from My horses."
                    : "No mares in this inventory are ready to enroll."
                  : "No breeding mares are ready to enroll. Show all mares, or link one from My horses."}
              </p>
            ) : null}
            {linkNotice ? <p className="rp-muted" role="status">{linkNotice}</p> : null}
          </div>
          <div className="rp-field">
            <label htmlFor="rp-enroll-role">Role</label>
            <select id="rp-enroll-role" value={enrollRole} onChange={(e) => setEnrollRole(e.target.value as MareRole)}>
              {Object.entries(ROLE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div className="rp-field">
            <label htmlFor="rp-enroll-own">Ownership</label>
            <select id="rp-enroll-own" value={enrollOwnership} onChange={(e) => setEnrollOwnership(e.target.value as "stable" | "client")}>
              <option value="stable">Stable</option>
              <option value="client">Client</option>
            </select>
          </div>
          {enrollOwnership === "client" ? (
            <BarnClientPicker
              id="rp-enroll-client"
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
            id="rp-enroll"
            serviceMode={serviceMode}
            providerName={providerName}
            locationName={locationName}
            onMode={setServiceMode}
            onProvider={setProviderName}
            onLocation={setLocationName}
          />
        </div>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={!horseId}
          onClick={() =>
            void onEnroll({
              memberHorseId: horseId,
              role: enrollRole,
              ownership: enrollOwnership,
              billingClientId: enrollOwnership === "client" ? billingClientId || null : null,
              clientName: enrollOwnership === "client" ? clientName : "",
              ...servicePayload({ serviceMode, providerName, locationName }),
            })
          }
        >
          Enroll in reproduction
        </button>
      </section>
      {linking ? (
        <LinkMyHorsesPicker
          onClose={() => setLinking(false)}
          onLinked={(message) => {
            setLinking(false);
            setLinkNotice(message);
            onReloadBarn();
          }}
        />
      ) : null}
      <div className="rp-filters">
        <select aria-label="Ownership" value={ownership} onChange={(e) => setOwnership(e.target.value)}>
          <option value="all">All ownership</option>
          <option value="stable">Stable</option>
          <option value="client">Client</option>
        </select>
        <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">All roles</option>
          {Object.entries(ROLE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {Object.entries(STATUS_LABEL).filter(([id]) => id !== "archived").map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Service" value={service} onChange={(e) => setService(e.target.value)}>
          <option value="all">All service</option>
          <option value="in_house">In-house</option>
          <option value="outsourced">Outsourced</option>
        </select>
      </div>
      <ul className="rp-list">
        {shown.map((mare) => {
          const facts = mareCardSummary(mare, { pregnancies, cycles });
          return (
          <li key={mare.id}>
            <div className="rp-row rp-mare-card">
              <MareThumb
                name={mare.horseName}
                src={photos.photoFor(mare.memberHorseId, mare)}
                camera
                onOpen={() => onViewMare(mare.memberHorseId)}
                onUpload={(file) => void photos.uploadMarePhoto(mare, file)}
              />
              <Link className="rp-mare-card-body" to={`/workspace/reproduction/mares/${mare.memberHorseId}`}>
                <h3>{mare.horseName}</h3>
                <HorsePedigreeLine horse={mare} />
                <p className="rp-muted">{mare.ownership === "client" ? mare.clientName || "Client" : "Stable"} · {ROLE_LABEL[mare.role]}</p>
                {facts.length ? (
                  <div className="rp-mare-facts">
                    {facts.map((line) => (
                      <p key={line} className={line === "Stallion not set yet" ? "rp-muted" : undefined}>{line}</p>
                    ))}
                  </div>
                ) : null}
                <ServicePills serviceMode={mare.serviceMode} providerName={mare.providerName} locationName={mare.locationName} />
              </Link>
              <div className="rp-mare-card-side">
                <span className="rp-pill">{STATUS_LABEL[mare.reproductiveStatus as ReproStatus]}</span>
                <button type="button" className="rp-btn" onClick={() => onViewMare(mare.memberHorseId)}>View Mare</button>
              </div>
            </div>
          </li>
          );
        })}
      </ul>
      </>
      )}
    </>
  );
}

function RecipView({ recips, names, ets, onViewMare }: { recips: Mare[]; names: Map<string, string>; ets: EmbryoTransfer[]; onViewMare: (horseId: string) => void }) {
  const photos = useMarePhotos();
  const groups: RecipStatus[] = ["available", "synced", "assigned", "pregnant"];
  return (
    <div className="rp-grid">
      {groups.map((status) => (
        <section key={status} className="rp-card gx-glass">
          <h2>{RECIP_LABEL[status]}</h2>
          <ul className="rp-list">
            {recips.filter((mare) => mare.recipStatus === status).map((mare) => {
              const pairing = ets.find((et) => et.recipHorseId === mare.memberHorseId);
              return (
                <li key={mare.id} className="rp-row rp-mare-card">
                  <MareThumb
                    name={mare.horseName}
                    src={photos.photoFor(mare.memberHorseId, mare)}
                    camera
                    onOpen={() => onViewMare(mare.memberHorseId)}
                    onUpload={(file) => void photos.uploadMarePhoto(mare, file)}
                  />
                  <div className="rp-mare-card-body">
                    <button type="button" className="rp-mare-name" onClick={() => onViewMare(mare.memberHorseId)}>{mare.horseName}</button>
                    <p className="rp-muted">
                      Sync {showDay(mare.recipSyncDate)}
                      {pairing ? ` · Donor ${names.get(pairing.donorHorseId) ?? "mare"}` : ""}
                    </p>
                    <ServicePills serviceMode={mare.serviceMode} providerName={mare.providerName} locationName={mare.locationName} />
                  </div>
                  <button type="button" className="rp-btn" onClick={() => onViewMare(mare.memberHorseId)}>View Mare</button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EtView({
  ets,
  mares,
  names,
  staff,
  onSave,
  onBill,
}: {
  ets: EmbryoTransfer[];
  mares: Mare[];
  names: Map<string, string>;
  staff: boolean;
  onSave: (body: Record<string, unknown>, id?: string) => Promise<void>;
  onBill: (et: EmbryoTransfer) => Promise<void>;
}) {
  const [donorHorseId, setDonorHorseId] = useState("");
  const [flushDate, setFlushDate] = useState(todayDay());
  const [embryoCount, setEmbryoCount] = useState("1");
  const [embryoGrade, setEmbryoGrade] = useState("1");
  const [embryoStage, setEmbryoStage] = useState("");
  const [transferType, setTransferType] = useState<TransferType>("fresh");
  const [transferDate, setTransferDate] = useState("");
  const [recipHorseId, setRecipHorseId] = useState("");
  const [outcome, setOutcome] = useState<EtOutcome>("pending");
  const [serviceMode, setServiceMode] = useState<ServiceMode>("in_house");
  const [providerName, setProviderName] = useState("");
  const [locationName, setLocationName] = useState("");
  const [service, setService] = useState("all");
  const donors = mares.filter((mare) => mare.role === "donor" || mare.role === "both" || mare.role === "broodmare");
  const recips = mares.filter((mare) => mare.role === "recip" || mare.role === "both");
  const shown = ets.filter((et) => matchesServiceFilter(et.serviceMode, service));
  return (
    <>
      {donors.length === 0 ? (
        <p className="rp-muted">Enroll a donor mare before recording a flush. <Link to="/workspace/reproduction?tab=mares">Enroll a mare</Link></p>
      ) : (
      <section className="rp-card gx-glass">
        <h2>Record a flush / transfer</h2>
        <div className="rp-fields">
          <div className="rp-field">
            <label htmlFor="rp-donor">Donor</label>
            <select id="rp-donor" value={donorHorseId} onChange={(e) => setDonorHorseId(e.target.value)}>
              <option value="">Choose donor</option>
              {donors.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
            </select>
          </div>
          <div className="rp-field"><label htmlFor="rp-flush">Flush date</label><input id="rp-flush" type="date" value={flushDate} onChange={(e) => setFlushDate(e.target.value)} /></div>
          <div className="rp-field"><label htmlFor="rp-ecount">Embryo count</label><input id="rp-ecount" value={embryoCount} onChange={(e) => setEmbryoCount(e.target.value)} /></div>
          <div className="rp-field">
            <label htmlFor="rp-grade">Grade (1–4)</label>
            <select id="rp-grade" value={embryoGrade} onChange={(e) => setEmbryoGrade(e.target.value)}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="rp-field"><label htmlFor="rp-stage">Stage</label><input id="rp-stage" value={embryoStage} onChange={(e) => setEmbryoStage(e.target.value)} /></div>
          <div className="rp-field">
            <label htmlFor="rp-tt">Transfer type</label>
            <select id="rp-tt" value={transferType} onChange={(e) => setTransferType(e.target.value as TransferType)}>
              {Object.entries(TRANSFER_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div className="rp-field"><label htmlFor="rp-td">Transfer date</label><input id="rp-td" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} /></div>
          <div className="rp-field">
            <label htmlFor="rp-recip">Recipient</label>
            <select id="rp-recip" value={recipHorseId} onChange={(e) => setRecipHorseId(e.target.value)}>
              <option value="">Unassigned</option>
              {recips.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
            </select>
          </div>
          <div className="rp-field">
            <label htmlFor="rp-out">Outcome</label>
            <select id="rp-out" value={outcome} onChange={(e) => setOutcome(e.target.value as EtOutcome)}>
              {Object.entries(ET_OUTCOME_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <ServiceFields
            id="rp-et"
            serviceMode={serviceMode}
            providerName={providerName}
            locationName={locationName}
            onMode={setServiceMode}
            onProvider={setProviderName}
            onLocation={setLocationName}
          />
        </div>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={!donorHorseId}
          onClick={() =>
            void onSave({
              donorHorseId,
              flushDate,
              embryoCount: intOrNull(embryoCount),
              embryoGrade: intOrNull(embryoGrade),
              embryoStage,
              transferType,
              transferDate: transferDate || null,
              recipHorseId: recipHorseId || null,
              outcome,
              ...servicePayload({ serviceMode, providerName, locationName }),
            })
          }
        >
          Save embryo transfer
        </button>
      </section>
      )}
      <div className="rp-filters">
        <select aria-label="Transfer service" value={service} onChange={(e) => setService(e.target.value)}>
          <option value="all">All service</option>
          <option value="in_house">In-house</option>
          <option value="outsourced">Outsourced</option>
        </select>
      </div>
      <ul className="rp-list">
        {shown.map((et) => (
          <li key={et.id} className="rp-row">
            <div>
              <strong>{names.get(et.donorHorseId) ?? "Donor"} → {et.recipHorseId ? names.get(et.recipHorseId) ?? "Recip" : "Unassigned"}</strong>
              <p className="rp-muted">
                Flush {showDay(et.flushDate)} · {et.embryoCount ?? 0} embryo · Grade {et.embryoGrade ?? "—"} · {TRANSFER_LABEL[et.transferType]} · {ET_OUTCOME_LABEL[et.outcome]}
              </p>
              <ServicePills serviceMode={et.serviceMode} providerName={et.providerName} locationName={et.locationName} />
              {et.billingChargeId ? <span className="rp-badge-billed">Billed</span> : null}
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn" onClick={() => void onSave({ outcome: et.outcome === "transferred" ? "pregnant" : "transferred" }, et.id)}>
                Update outcome
              </button>
              {staff && !et.billingChargeId ? <button type="button" className="rp-btn" onClick={() => void onBill(et)}>Bill ET</button> : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function RemindersView({
  reminders,
  mares,
  recips,
  pregnancies,
  ets,
  names,
  onViewMare,
  onCreate,
  onComplete,
  onDismiss,
}: {
  reminders: Reminder[];
  mares: Mare[];
  recips: Mare[];
  pregnancies: Pregnancy[];
  ets: EmbryoTransfer[];
  names: Map<string, string>;
  onViewMare: (horseId: string, recip?: MareDrawerTarget["recip"]) => void;
  onCreate: (body: Record<string, unknown>) => Promise<void>;
  onComplete: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}) {
  const photos = useMarePhotos();
  const [status, setStatus] = useState<ReminderStatus | "all">("pending");
  const [horseId, setHorseId] = useState("");
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const shown = reminders.filter((item) => status === "all" || item.status === status);
  return (
    <>
      {mares.length === 0 ? null : (
      <section className="rp-card gx-glass">
        <h2>New reminder</h2>
        <div className="rp-fields">
          <div className="rp-field">
            <label htmlFor="rp-rem-mare">Mare</label>
            <select id="rp-rem-mare" value={horseId} onChange={(e) => setHorseId(e.target.value)}>
              <option value="">Choose mare</option>
              {mares.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
            </select>
          </div>
          <div className="rp-field"><label htmlFor="rp-rem-title">Title</label><input id="rp-rem-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="rp-field"><label htmlFor="rp-rem-due">Due</label><input id="rp-rem-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></div>
        </div>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={!horseId || !title || !dueAt}
          onClick={() => void onCreate({ memberHorseId: horseId, title, dueAt: fromLocalInput(dueAt), reminderType: "custom" })}
        >
          Create reminder
        </button>
      </section>
      )}
      <div className="rp-filters">
        <select aria-label="Reminder status" value={status} onChange={(e) => setStatus(e.target.value as ReminderStatus | "all")}>
          <option value="all">All</option>
          {Object.entries(REMINDER_STATUS_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <ul className="rp-list">
        {shown.map((item) => {
          const mare = mares.find((row) => row.memberHorseId === item.memberHorseId) ?? recips.find((row) => row.memberHorseId === item.memberHorseId) ?? null;
          const recipGuess = recipForReminder(item, { mares, recips, pregnancies, ets, names });
          const recip = recipGuess
            ? recipForReminder(item, {
                mares,
                recips,
                pregnancies,
                ets,
                names,
                collar: photos.collarFor(recipSubjectId(recipGuess.horseId, recipGuess.label)),
              })
            : null;
          const mareName = mare?.horseName ?? names.get(item.memberHorseId) ?? "Mare";
          return (
          <li key={item.id} className="rp-row rp-mare-card">
            <MareThumb
              name={mareName}
              src={photos.photoFor(item.memberHorseId, mare)}
              camera
              onOpen={() => onViewMare(item.memberHorseId, recip)}
              onUpload={(file) => mare && void photos.uploadMarePhoto(mare, file)}
            />
            <div className="rp-mare-card-body">
              <button type="button" className="rp-mare-name" onClick={() => onViewMare(item.memberHorseId, recip)}>{item.title}</button>
              <p className="rp-muted">{showWhen(item.dueAt)} · {REMINDER_LABEL[item.reminderType]} · {REMINDER_STATUS_LABEL[item.status]}</p>
              {recip ? <span className="rp-pill is-recip">{recip.badge}</span> : null}
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn" onClick={() => onViewMare(item.memberHorseId, recip)}>View Mare</button>
              {item.status === "pending" || item.status === "sent" ? (
                <>
                  <button type="button" className="rp-btn" onClick={() => void onComplete(item.id)}>Complete</button>
                  <button type="button" className="rp-btn" onClick={() => void onDismiss(item.id)}>Dismiss</button>
                </>
              ) : null}
            </div>
          </li>
          );
        })}
      </ul>
    </>
  );
}

function FoalingView({
  pregnancies,
  names,
  mares,
  recips,
  reminders,
  ets,
  barn,
  clients,
  canManage,
  deleteEnabled,
  barnRole,
  stableName,
  selectedId,
  api,
  staff,
  boardView,
  foalingEvents,
  foalingSchedule,
  today,
  onBoardView,
  onViewMare,
  onReload,
  onReloadBarn,
  onPregnancies,
}: {
  pregnancies: Pregnancy[];
  names: Map<string, string>;
  mares: Mare[];
  recips: Mare[];
  reminders: Reminder[];
  ets: EmbryoTransfer[];
  barn: { id: string; horseName: string; sex: string; status?: string; ownership?: string; clientName?: string; billingClientId?: string | null; role?: string | null }[];
  clients: ReturnType<typeof useBarnClients>;
  canManage: boolean;
  deleteEnabled: boolean;
  barnRole: string;
  stableName: string;
  selectedId: string | null;
  api: ReturnType<typeof useReproApi>;
  staff: boolean;
  boardView: "list" | "calendar";
  foalingEvents: ReproCalEvent[];
  foalingSchedule: FoalingScheduleRow[];
  today: string;
  onBoardView: (view: "list" | "calendar") => void;
  onViewMare: (horseId: string, recip?: MareDrawerTarget["recip"]) => void;
  onReload: () => void | Promise<unknown>;
  onReloadBarn: () => void;
  onPregnancies: (next: (current: Pregnancy[]) => Pregnancy[]) => void;
}) {
  const photos = useMarePhotos();
  const [openId, setOpenId] = useState(selectedId ?? "");
  const [detail, setDetail] = useState<{ pregnancy: Pregnancy; watchLogs: WatchLog[]; foaling: Foaling | null } | null>(null);
  const [carryingHorseId, setCarryingHorseId] = useState("");
  const [conceptionDate, setConceptionDate] = useState(todayDay());
  const [stallionId, setStallionId] = useState("");
  const [stallionName, setStallionName] = useState("");
  const [addingClient, setAddingClient] = useState(false);
  const [createdHorseId, setCreatedHorseId] = useState("");
  const [savingPregnancy, setSavingPregnancy] = useState(false);
  const [pregnancyError, setPregnancyError] = useState("");
  const [duplicateNote, setDuplicateNote] = useState("");
  const [duplicateId, setDuplicateId] = useState("");
  const [highlightId, setHighlightId] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ pregnancy: Pregnancy; mareName: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [undo, setUndo] = useState<{ pregnancy: Pregnancy; mareName: string } | null>(null);
  const [justEnrolledIds, setJustEnrolledIds] = useState<string[]>([]);
  const savingLock = useRef(false);
  const enrolledMares = mares.filter((mare) => mare.reproductiveStatus !== "archived");
  const enrolledIds = [...enrolledMares.map((mare) => mare.memberHorseId), ...justEnrolledIds];
  const inventoryMares = unenrolledInventoryMares(barn, enrolledIds);
  const listedCarryIds = new Set([...enrolledMares.map((mare) => mare.memberHorseId), ...inventoryMares.map((horse) => horse.id)]);
  const canOpenPregnancy = enrolledMares.length > 0 || inventoryMares.length > 0 || canManage;
  const active = uniquePregnancies(pregnancies).filter((item) => item.status === "in_foal" || item.status === "foal_watch" || item.status === "foaled");
  const horseRoleFor = (horseId: string) => barn.find((horse) => horse.id === horseId)?.role ?? null;
  const canDeleteRecord = (horseId: string) => deleteEnabled && canDeletePregnancy(barnRole, horseRoleFor(horseId));
  const pointToPregnancy = (id: string) => {
    if (!id) return;
    setHighlightId(id);
    window.requestAnimationFrame(() => {
      document.getElementById(`rp-preg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  useEffect(() => {
    if (!openId) {
      setDetail(null);
      return;
    }
    api.pregnancy(openId).then(setDetail).catch(() => setDetail(null));
  }, [api, openId]);

  useEffect(() => {
    if (!highlightId) return;
    document.getElementById(`rp-preg-${highlightId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, pregnancies]);

  return (
    <>
      <BoardToggle view={boardView} calendarLabel="Foaling Calendar" onView={onBoardView} />
      {boardView === "calendar" ? <FoalingCalendar events={foalingEvents} schedule={foalingSchedule} today={today} onViewMare={onViewMare} /> : (
      <>
      {!canOpenPregnancy ? (
        <section className="rp-card gx-glass">
          <h2>Enroll a mare first</h2>
          <p className="rp-muted">A pregnancy needs an enrolled mare.</p>
          <Link className="rp-btn is-primary" to="/workspace/reproduction?tab=mares">Enroll mare</Link>
        </section>
      ) : (
      <section className="rp-card gx-glass">
        <h2>Open a pregnancy</h2>
        {enrolledMares.length === 0 ? (
          <p className="rp-muted">
            {canManage
              ? "A pregnancy needs a mare. Pick one already in inventory, or add a client mare."
              : "A pregnancy needs a mare. Pick one already in inventory."}
          </p>
        ) : null}
        <div className="rp-fields">
          <div className="rp-field is-wide">
            <label htmlFor="rp-carry">Carrying mare</label>
            <select id="rp-carry" value={carryingHorseId} onChange={(e) => setCarryingHorseId(e.target.value)}>
              <option value="">Choose mare</option>
              {enrolledMares.map((mare) => (
                <option key={mare.memberHorseId} value={mare.memberHorseId}>
                  {marePickerLabel(mare.horseName, mare.ownership, mare.clientName)}
                </option>
              ))}
              {inventoryMares.map((horse) => (
                <option key={horse.id} value={horse.id}>
                  {marePickerLabel(horse.horseName, horse.ownership, horse.clientName)}
                </option>
              ))}
              {carryingHorseId && !listedCarryIds.has(carryingHorseId) ? (
                <option value={carryingHorseId}>Selected mare</option>
              ) : null}
            </select>
            {canManage ? (
              <button type="button" className="rp-link-horses" onClick={() => setAddingClient((open) => !open)}>
                Add a client mare
              </button>
            ) : null}
            {canManage && addingClient ? (
              <AddClientMare
                id="rp-carry-new"
                clients={clients}
                stableName={stableName}
                api={api}
                createdHorseId={createdHorseId}
                onCreated={(id) => {
                  setCreatedHorseId(id);
                  onReloadBarn();
                }}
                onSaved={(id) => {
                  setCreatedHorseId("");
                  setAddingClient(false);
                  setCarryingHorseId(id);
                  onReloadBarn();
                  onReload();
                }}
                onCancel={() => setAddingClient(false)}
              />
            ) : null}
          </div>
          <div className="rp-field"><label htmlFor="rp-conc">Conception date</label><input id="rp-conc" type="date" value={conceptionDate} onChange={(e) => setConceptionDate(e.target.value)} /></div>
          <StallionPicker
            id="rp-preg-sire"
            stallionId={stallionId}
            stallionName={stallionName}
            onChange={({ stallionId: nextId, stallionName: nextName }) => {
              setStallionId(nextId);
              setStallionName(nextName);
            }}
          />
        </div>
        {pregnancyError ? <p className="rp-add-mare-error" role="alert">{pregnancyError}</p> : null}
        {duplicateNote ? (
          <p className="rp-saved-note" role="status">
            {duplicateNote}{" "}
            {duplicateId ? (
              <button type="button" className="rp-link-horses" onClick={() => pointToPregnancy(duplicateId)}>
                Show pregnancy
              </button>
            ) : null}
          </p>
        ) : null}
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={!carryingHorseId || savingPregnancy}
          aria-busy={savingPregnancy}
          onClick={() => {
            if (!carryingHorseId || savingLock.current) return;
            savingLock.current = true;
            setSavingPregnancy(true);
            setPregnancyError("");
            setDuplicateNote("");
            setDuplicateId("");
            const idempotencyKey = newPregnancyIdempotencyKey();
            void (async () => {
              try {
                const enrolled = enrolledIds.includes(carryingHorseId);
                if (!enrolled) {
                  const horse = barn.find((item) => item.id === carryingHorseId);
                  if (!horse) throw new Error("Choose a mare.");
                  await api.enroll(enrollExistingMareBody(horse));
                  setJustEnrolledIds((current) => (current.includes(horse.id) ? current : [...current, horse.id]));
                }
                const saved = await api.createPregnancy({
                  carryingHorseId,
                  conceptionDate,
                  ...stallionPayload(stallionId, stallionName),
                  expectedFoalingDate: expectedFoalingFrom(conceptionDate) || undefined,
                }, idempotencyKey);
                if (saved.pregnancy?.id && saved.pregnancy.status) {
                  onPregnancies((current) => uniquePregnancies([...current, saved.pregnancy]));
                }
                await onReload();
              } catch (reason) {
                if (isDuplicatePregnancy(reason)) {
                  const existingId = duplicatePregnancyId(reason);
                  setDuplicateNote("This pregnancy is already saved.");
                  setDuplicateId(existingId);
                  await onReload();
                  if (existingId) pointToPregnancy(existingId);
                } else {
                  setPregnancyError(reproError(reason, "The pregnancy couldn't be saved. Try again."));
                }
              } finally {
                savingLock.current = false;
                setSavingPregnancy(false);
              }
            })();
          }}
        >
          {savingPregnancy ? "Saving…" : "Save pregnancy"}
        </button>
      </section>
      )}
      <ul className="rp-list">
        {active.map((preg) => {
          const progress = gestationProgress(preg.conceptionDate, preg.expectedFoalingDate);
          const mareId = displayMareId(preg);
          const mare = mares.find((item) => item.memberHorseId === mareId) ?? mares.find((item) => item.memberHorseId === preg.carryingHorseId) ?? recips.find((item) => item.memberHorseId === preg.carryingHorseId);
          const recip = recipForPregnancy(preg, {
            mares,
            recips,
            ets,
            reminders,
            names,
            collar: photos.collarFor(recipSubjectId(preg.carryingHorseId !== mareId ? preg.carryingHorseId : null, preg.notes)),
          });
          const foaledAt = preg.foaledAt || mare?.foaledAt || "";
          const breedDates = preg.breedDates?.length ? preg.breedDates : mare?.breedDates ?? [];
          const mareName = names.get(mareId) ?? mare?.horseName ?? "Mare";
          const showDelete = canDeleteRecord(mareId) || canDeleteRecord(preg.carryingHorseId);
          return (
            <li
              key={preg.id}
              id={`rp-preg-${preg.id}`}
              data-pregnancy-id={preg.id}
              className={`rp-card gx-glass${highlightId === preg.id ? " is-found" : ""}`}
            >
              <div className="rp-row rp-mare-card">
                <MareThumb
                  name={mareName}
                  src={photos.photoFor(mareId, mare)}
                  camera
                  onOpen={() => onViewMare(mareId, recip)}
                  onUpload={(file) => mare && void photos.uploadMarePhoto(mare, file)}
                />
                <div className="rp-mare-card-body">
                  <button type="button" className="rp-mare-name" onClick={() => onViewMare(mareId, recip)}>{mareName}</button>
                  <p className="rp-muted">
                    {preg.donorHorseId && preg.donorHorseId !== preg.carryingHorseId ? `Genetic dam ${names.get(preg.donorHorseId) ?? "donor"} · ` : ""}
                    {actualStallionName(preg.stallionName) ? `In foal to ${actualStallionName(preg.stallionName)}` : "Stallion not set yet"} · {PREGNANCY_STATE_LABEL[preg.status]}
                  </p>
                  {recip ? <span className="rp-pill is-recip">{recip.badge}</span> : null}
                  {breedDates.length ? <p className="rp-muted">Bred {breedDates.map((day) => formatDay(day) || showDay(day)).join(", ")}</p> : null}
                  {preg.status === "foaled" && foaledAt ? (
                    <p>Foaled {formatDay(foaledAt) || showDay(foaledAt)}</p>
                  ) : (
                    <p>Expected {showDay(preg.expectedFoalingDate)} · Foal watch {showDay(preg.foalWatchStartDate)} · Day {progress.days} of 340</p>
                  )}
                  {preg.status !== "foaled" ? <div className="rp-progress" aria-hidden="true"><span style={{ width: `${progress.pct}%` }} /></div> : null}
                </div>
                <div className="rp-actions">
                  <button type="button" className="rp-btn" onClick={() => onViewMare(mareId, recip)}>View Mare</button>
                  <button type="button" className="rp-btn" onClick={() => setOpenId(preg.id)}>View Details</button>
                  {showDelete ? (
                    <PregnancyCardMenu mareName={mareName} onDelete={() => setPendingDelete({ pregnancy: preg, mareName })} />
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {detail ? (
        <PregnancyDetail
          detail={detail}
          api={api}
          staff={staff}
          names={names}
          canDelete={canDeleteRecord(detail.pregnancy.carryingHorseId)}
          onDelete={() => setPendingDelete({
            pregnancy: detail.pregnancy,
            mareName: names.get(detail.pregnancy.carryingHorseId) ?? "this mare",
          })}
          onReload={() => { onReload(); api.pregnancy(detail.pregnancy.id).then(setDetail); }}
        />
      ) : null}
      {pendingDelete ? (
        <ReproSheet title="Delete pregnancy" label="Delete pregnancy" onClose={() => !deleting && setPendingDelete(null)}>
          <p>Delete this pregnancy record for {pendingDelete.mareName}? You can undo right after.</p>
          {pregnancyError ? <p className="rp-add-mare-error" role="alert">{pregnancyError}</p> : null}
          <div className="rp-actions">
            <button type="button" className="rp-btn" disabled={deleting} data-autofocus onClick={() => setPendingDelete(null)}>Cancel</button>
            <button
              type="button"
              className="rp-btn is-danger"
              disabled={deleting}
              onClick={() => {
                void (async () => {
                  if (!pendingDelete || deleting) return;
                  setDeleting(true);
                  setPregnancyError("");
                  try {
                    await api.deletePregnancy(pendingDelete.pregnancy.id);
                    onPregnancies((current) => current.filter((item) => item.id !== pendingDelete.pregnancy.id));
                    if (openId === pendingDelete.pregnancy.id) setOpenId("");
                    setUndo({ pregnancy: pendingDelete.pregnancy, mareName: pendingDelete.mareName });
                    setPendingDelete(null);
                  } catch (reason) {
                    setPregnancyError(reproError(reason, "The pregnancy couldn't be deleted. Try again."));
                  } finally {
                    setDeleting(false);
                  }
                })();
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </ReproSheet>
      ) : null}
      {undo ? (
        <BriefNotice
          key={undo.pregnancy.id}
          seconds={8}
          title="Pregnancy deleted."
          onClose={() => setUndo(null)}
        >
          <button
            type="button"
            className="brief-notice-link"
            onClick={() => {
              const restored = undo;
              setUndo(null);
              void api.restorePregnancy(restored.pregnancy.id).then((body) => {
                onPregnancies((current) => uniquePregnancies([body.pregnancy ?? restored.pregnancy, ...current]));
                void onReload();
              }).catch((reason) => {
                setPregnancyError(reproError(reason, "The pregnancy couldn't be restored. Try again."));
              });
            }}
          >
            Undo
          </button>
        </BriefNotice>
      ) : null}
      </>
      )}
    </>
  );
}

function PregnancyDetail({
  detail,
  api,
  staff,
  names,
  canDelete,
  onDelete,
  onReload,
}: {
  detail: { pregnancy: Pregnancy; watchLogs: WatchLog[]; foaling: Foaling | null };
  api: ReturnType<typeof useReproApi>;
  staff: boolean;
  names: Map<string, string>;
  canDelete: boolean;
  onDelete: () => void;
  onReload: () => void;
}) {
  const [udderScore, setUdderScore] = useState("");
  const [waxing, setWaxing] = useState(false);
  const [milkCalciumPpm, setMilkCalciumPpm] = useState("");
  const [milkPh, setMilkPh] = useState("");
  const [vulvaRelaxation, setVulvaRelaxation] = useState("");
  const [tailheadRelaxation, setTailheadRelaxation] = useState("");
  const [temperatureF, setTemperatureF] = useState("");
  const [alertLevel, setAlertLevel] = useState<AlertLevel>("normal");
  const [notes, setNotes] = useState("");
  const [foalSex, setFoalSex] = useState<"colt" | "filly">("filly");
  const [foalColor, setFoalColor] = useState("");
  const [foalMarkings, setFoalMarkings] = useState("");
  const [birthWeightLbs, setBirthWeightLbs] = useState("");
  const [presentation, setPresentation] = useState("");
  const [foaledAt, setFoaledAt] = useState(todayDay());
  const [foalName, setFoalName] = useState("");

  return (
    <section className="rp-card gx-glass">
      <div className="rp-detail-head">
        <h2>Foal watch · {names.get(detail.pregnancy.carryingHorseId) ?? "Mare"}</h2>
        {canDelete ? (
          <PregnancyCardMenu
            mareName={names.get(detail.pregnancy.carryingHorseId) ?? "Mare"}
            onDelete={onDelete}
          />
        ) : null}
      </div>
      <div className="rp-fields">
        <div className="rp-field"><label htmlFor="rp-udder">Udder score</label><input id="rp-udder" value={udderScore} onChange={(e) => setUdderScore(e.target.value)} /></div>
        <div className="rp-field"><label><input type="checkbox" checked={waxing} onChange={(e) => setWaxing(e.target.checked)} /> Waxing</label></div>
        <div className="rp-field"><label htmlFor="rp-ca">Milk calcium ppm</label><input id="rp-ca" value={milkCalciumPpm} onChange={(e) => setMilkCalciumPpm(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-ph">Milk pH</label><input id="rp-ph" value={milkPh} onChange={(e) => setMilkPh(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-vulva">Vulva relaxation</label><input id="rp-vulva" value={vulvaRelaxation} onChange={(e) => setVulvaRelaxation(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-tail">Tailhead relaxation</label><input id="rp-tail" value={tailheadRelaxation} onChange={(e) => setTailheadRelaxation(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-temp">Temperature °F</label><input id="rp-temp" value={temperatureF} onChange={(e) => setTemperatureF(e.target.value)} /></div>
        <div className="rp-field">
          <label htmlFor="rp-alert">Alert level</label>
          <select id="rp-alert" value={alertLevel} onChange={(e) => setAlertLevel(e.target.value as AlertLevel)}>
            {Object.entries(ALERT_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="rp-field is-wide"><label htmlFor="rp-wnotes">Barn notes</label><textarea id="rp-wnotes" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      </div>
      <button
        type="button"
        className="rp-btn is-primary"
        onClick={() =>
          void api.addWatchLog(detail.pregnancy.id, {
            udderScore: intOrNull(udderScore),
            waxing,
            milkCalciumPpm: intOrNull(milkCalciumPpm),
            milkPh: numOrNull(milkPh),
            vulvaRelaxation: intOrNull(vulvaRelaxation),
            tailheadRelaxation: intOrNull(tailheadRelaxation),
            temperatureF: numOrNull(temperatureF),
            alertLevel,
            notes,
          }).then(onReload)
        }
      >
        Save foal watch log
      </button>
      <ul className="rp-list">
        {detail.watchLogs.map((log) => (
          <li key={log.id} className="rp-row">
            <div>
              <strong>{ALERT_LABEL[log.alertLevel]} · {showWhen(log.checkedAt)}</strong>
              <p className="rp-muted">Udder {log.udderScore ?? "—"} · Ca {log.milkCalciumPpm ?? "—"} · pH {log.milkPh ?? "—"} · {log.temperatureF ?? "—"}°F</p>
            </div>
          </li>
        ))}
      </ul>
      <h3>Record foaling</h3>
      <div className="rp-fields">
        <div className="rp-field">
          <label htmlFor="rp-foaled-at">Foaling date</label>
          <input id="rp-foaled-at" type="date" value={foaledAt} onChange={(e) => setFoaledAt(e.target.value)} />
        </div>
        <div className="rp-field">
          <label htmlFor="rp-fsex">Foal sex</label>
          <select id="rp-fsex" value={foalSex} onChange={(e) => setFoalSex(e.target.value as "colt" | "filly")}>
            <option value="filly">Filly</option>
            <option value="colt">Colt</option>
          </select>
        </div>
        <div className="rp-field"><label htmlFor="rp-fcolor">Color</label><input id="rp-fcolor" value={foalColor} onChange={(e) => setFoalColor(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-fmark">Markings</label><input id="rp-fmark" value={foalMarkings} onChange={(e) => setFoalMarkings(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-fwt">Birth weight (lbs)</label><input id="rp-fwt" value={birthWeightLbs} onChange={(e) => setBirthWeightLbs(e.target.value)} /></div>
        <div className="rp-field"><label htmlFor="rp-fpres">Presentation</label><input id="rp-fpres" value={presentation} onChange={(e) => setPresentation(e.target.value)} /></div>
      </div>
      <button
        type="button"
        className="rp-btn is-primary"
        onClick={() =>
          void api.recordFoaling(detail.pregnancy.id, {
            foaledAt: foaledAt || todayDay(),
            foalSex,
            foalColor,
            foalMarkings,
            birthWeightLbs: numOrNull(birthWeightLbs),
            presentation,
          }).then(onReload)
        }
      >
        Record foaling
      </button>
      {detail.foaling ? (
        <div className="rp-actions">
          <p>Foaled {formatDay(detail.foaling.foaledAt) || showDay(detail.foaling.foaledAt)}</p>
          {detail.foaling.billingChargeId ? <span className="rp-badge-billed">Billed</span> : null}
          {staff && !detail.foaling.billingChargeId ? (
            <button type="button" className="rp-btn" onClick={() => void api.charge({ memberHorseId: detail.pregnancy.carryingHorseId, presetId: "foaling", foalingRecordId: detail.foaling?.id }).then(onReload)}>
              Bill foaling {moneyCents(50000)}
            </button>
          ) : null}
          {detail.foaling.createdMemberHorseId ? (
            <Link className="rp-btn is-primary" to={`/inventory/${detail.foaling.createdMemberHorseId}`}>Open foal in inventory</Link>
          ) : (
            <>
              <div className="rp-field">
                <label htmlFor="rp-foal-name">Foal name</label>
                <input id="rp-foal-name" placeholder="Foal name" value={foalName} onChange={(e) => setFoalName(e.target.value)} />
              </div>
              <button type="button" className="rp-btn is-primary" onClick={() => void api.createFoal(detail.foaling!.id, foalName || undefined).then(onReload)}>
                Create foal in inventory
              </button>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
