import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useBarnInventory } from "../barnInventory";
import { StayblzLoading } from "../components/StartupLoader";
import { useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import { zoneDateInput } from "../appTime";
import { useReproApi } from "./api";
import { breedingCalendarEvents, foalingCalendarEvents, foalingMasterSchedule, type FoalingScheduleRow, type ReproCalEvent } from "./calendarEvents";
import { expectedFoalingFrom, formatDay, mareCardSummary } from "./dates";
import { isSchemaPending, reproError } from "./errors";
import { fromLocalInput, gestationProgress, intOrNull, moneyCents, numOrNull, showDay, showWhen, todayDay } from "./format";
import FoalingBilling from "./FoalingBilling";
import FoalingCalendar from "./FoalingCalendar";
import ReproCalendar from "./ReproCalendar";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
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

const DATASETS = [
  "overview",
  "mares",
  "recips",
  "ets",
  "reminders",
  "pregnancies",
  "cycles",
  "checks",
  "frozen",
  "icsi",
] as const;

type Dataset = (typeof DATASETS)[number];

const EMPTY_READY: Record<Dataset, boolean> = {
  overview: false,
  mares: false,
  recips: false,
  ets: false,
  reminders: false,
  pregnancies: false,
  cycles: false,
  checks: false,
  frozen: false,
  icsi: false,
};

function tabDatasets(
  tab: TabId,
  boardView: "list" | "calendar",
  etView: "transfers" | "recips",
): { blocking: Dataset[]; background: Dataset[] } {
  if (tab === "overview") return { blocking: ["overview", "mares"], background: [] };
  if (tab === "mares") {
    if (boardView === "calendar") {
      return { blocking: ["mares", "pregnancies", "cycles", "recips", "checks", "reminders", "ets"], background: [] };
    }
    return { blocking: ["mares", "pregnancies", "cycles"], background: [] };
  }
  if (tab === "reminders") return { blocking: ["reminders", "mares"], background: [] };
  if (tab === "foaling") {
    if (boardView === "calendar") return { blocking: ["pregnancies", "mares", "reminders"], background: [] };
    return { blocking: ["pregnancies", "mares"], background: [] };
  }
  if (tab === "foaling-billing") return { blocking: ["mares"], background: [] };
  if (tab === "et-recips") {
    if (etView === "recips") return { blocking: ["recips", "ets", "mares"], background: [] };
    return { blocking: ["ets", "mares"], background: [] };
  }
  if (tab === "icsi") return { blocking: ["icsi", "mares"], background: [] };
  return { blocking: ["frozen"], background: ["mares", "recips"] };
}

function tabLoadingLabel(tab: TabId) {
  if (tab === "frozen") return "Loading frozen embryos…";
  if (tab === "mares") return "Loading mares…";
  if (tab === "reminders") return "Loading reminders…";
  if (tab === "foaling") return "Loading foaling…";
  if (tab === "foaling-billing") return "Loading foaling billing…";
  if (tab === "et-recips") return "Loading embryo transfers…";
  if (tab === "icsi") return "Loading ICSI sessions…";
  return "Loading reproduction…";
}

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
  const clients = useBarnClients(stableId);
  const [walkOpen, setWalkOpen] = useState(false);
  const [enrollNotice, setEnrollNotice] = useState("");
  const [ready, setReady] = useState(EMPTY_READY);
  const [loadingFrozen, setLoadingFrozen] = useState(false);
  const readyRef = useRef(EMPTY_READY);
  const inflightRef = useRef<Partial<Record<Dataset, Promise<void>>>>({});
  const genRef = useRef(0);
  const navigate = useNavigate();
  const enrolledMares = mares.filter((mare) => mare.reproductiveStatus !== "archived");
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const mare of mares) map.set(mare.memberHorseId, mare.horseName);
    for (const mare of recips) map.set(mare.memberHorseId, mare.horseName);
    for (const horse of barn.items ?? []) map.set(horse.id, horse.horseName);
    return map;
  }, [mares, recips, barn.items]);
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

  const markReady = (key: Dataset, value: boolean) => {
    readyRef.current = { ...readyRef.current, [key]: value };
    setReady(readyRef.current);
  };

  const fetchDataset = useCallback((key: Dataset, force = false): Promise<void> => {
    if (!stableId || !flags.reproduction) return Promise.resolve();
    if (!force && readyRef.current[key]) return Promise.resolve();
    if (!force && inflightRef.current[key]) return inflightRef.current[key]!;
    const gen = genRef.current;
    if (key === "frozen" && !readyRef.current.frozen) setLoadingFrozen(true);
    const pending: { run?: Promise<void> } = {};
    const run = (async () => {
      try {
        if (key === "overview") {
          const ov = await api.overview();
          if (gen !== genRef.current) return;
          setOverview(ov);
        } else if (key === "mares") {
          const mareBody = await api.mares();
          if (gen !== genRef.current) return;
          setMares((mareBody.mares ?? []).map((mare) => withServiceFields(mare as unknown as Record<string, unknown>) as Mare));
        } else if (key === "recips") {
          const recipBody = await api.recips();
          if (gen !== genRef.current) return;
          setRecips((recipBody.recips ?? []).map((mare) => withServiceFields(mare as unknown as Record<string, unknown>) as Mare));
        } else if (key === "ets") {
          const etBody = await api.embryoTransfers();
          if (gen !== genRef.current) return;
          setEts((etBody.embryoTransfers ?? []).map((et) => withServiceFields(et as unknown as Record<string, unknown>) as EmbryoTransfer));
        } else if (key === "reminders") {
          const remBody = await api.reminders();
          if (gen !== genRef.current) return;
          setReminders(remBody.reminders ?? []);
        } else if (key === "pregnancies") {
          const pregBody = await api.pregnancies();
          if (gen !== genRef.current) return;
          setPregnancies(pregBody.pregnancies ?? []);
        } else if (key === "cycles") {
          try {
            const cycleBody = await api.cycles();
            if (gen !== genRef.current) return;
            setCycles(cycleBody.cycles ?? []);
          } catch (reason) {
            if (isSchemaPending(reason)) throw reason;
            if (gen !== genRef.current) return;
            setCycles([]);
          }
        } else if (key === "checks") {
          try {
            const checkBody = await api.checks();
            if (gen !== genRef.current) return;
            setChecks(checkBody.checks ?? []);
          } catch (reason) {
            if (isSchemaPending(reason)) throw reason;
            if (gen !== genRef.current) return;
            setChecks([]);
          }
        } else if (key === "frozen") {
          try {
            const frozenBody = await api.frozenEmbryos();
            if (gen !== genRef.current) return;
            setFrozen(frozenBody.items ?? []);
          } catch (reason) {
            if (isSchemaPending(reason)) throw reason;
            if (gen !== genRef.current) return;
            setFrozen([]);
          }
        } else {
          try {
            const icsiBody = await api.icsiSessions();
            if (gen !== genRef.current) return;
            setIcsi(icsiBody.sessions ?? []);
          } catch (reason) {
            if (isSchemaPending(reason)) throw reason;
            if (gen !== genRef.current) return;
            setIcsi([]);
          }
        }
        if (gen !== genRef.current) return;
        markReady(key, true);
        setSchema(false);
        setError("");
      } catch (reason) {
        if (gen !== genRef.current) return;
        if (isSchemaPending(reason)) setSchema(true);
        else setError(reproError(reason));
      } finally {
        if (inflightRef.current[key] === pending.run) {
          inflightRef.current[key] = undefined;
          if (gen === genRef.current && key === "frozen") setLoadingFrozen(false);
        }
      }
    })();
    pending.run = run;
    inflightRef.current[key] = run;
    return run;
  }, [api, flags.reproduction, stableId]);

  const ensureDatasets = useCallback((keys: Dataset[], force = false) => {
    return Promise.all(keys.map((key) => fetchDataset(key, force)));
  }, [fetchDataset]);

  const refreshIfLoaded = (keys: Dataset[]) => {
    for (const key of keys) {
      if (readyRef.current[key] || inflightRef.current[key]) void fetchDataset(key, true);
    }
  };

  useEffect(() => {
    genRef.current += 1;
    readyRef.current = { ...EMPTY_READY };
    inflightRef.current = {};
    setReady({ ...EMPTY_READY });
    setOverview(null);
    setMares([]);
    setRecips([]);
    setEts([]);
    setReminders([]);
    setPregnancies([]);
    setCycles([]);
    setChecks([]);
    setFrozen([]);
    setIcsi([]);
    setSchema(false);
    setError("");
    setLoadingFrozen(false);
  }, [stableId, flags.reproduction]);

  useEffect(() => {
    if (!stableId || !flags.reproduction) return;
    const { blocking, background } = tabDatasets(tab, boardView, etView);
    void ensureDatasets(blocking);
    for (const key of background) void fetchDataset(key);
  }, [tab, boardView, etView, stableId, flags.reproduction, ensureDatasets, fetchDataset]);

  const tabReady = tabDatasets(tab, boardView, etView).blocking.every((key) => ready[key]);

  useEffect(() => {
    if (enrolledMares.length > 0) setEnrollNotice("");
  }, [enrolledMares.length]);

  useEffect(() => {
    if (tab !== "mares" || !enrollNotice || !tabReady) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("rp-enroll")?.scrollIntoView({ behavior: "smooth", block: "start" });
      const field = document.getElementById("rp-enroll-horse");
      if (field instanceof HTMLElement) field.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab, enrollNotice, tabReady]);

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
      {!schema && !tabReady && !error && tab !== "frozen" ? <StayblzLoading label={tabLoadingLabel(tab)} /> : null}
      {!schema && tabReady && tab === "overview" ? (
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
      {!schema && tabReady && tab === "mares" ? (
        <MaresView
          mares={mares}
          pregnancies={pregnancies}
          cycles={cycles}
          barn={barn.items ?? []}
          clients={clients}
          notice={enrollNotice}
          boardView={boardView}
          breedingEvents={breedingEvents}
          today={today}
          onBoardView={setBoardView}
          onDismissNotice={() => setEnrollNotice("")}
          onReloadBarn={() => barn.reload()}
          onEnroll={async (body) => {
            await api.enroll(body);
            setEnrollNotice("");
            refreshIfLoaded(["mares", "overview", "pregnancies", "cycles"]);
          }}
        />
      ) : null}
      {!schema && tabReady && tab === "et-recips" ? (
        <>
          <div className="rp-tabs" aria-label="Embryo transfer views">
            <button type="button" className={`rp-tab${etView === "transfers" ? " is-on" : ""}`} onClick={() => setParams({ tab: "et-recips", view: "transfers" })}>Transfers</button>
            <button type="button" className={`rp-tab${etView === "recips" ? " is-on" : ""}`} onClick={() => setParams({ tab: "et-recips", view: "recips" })}>Recip pool</button>
          </div>
          {etView === "recips" ? <RecipView recips={recips} names={names} ets={ets} /> : (
            <EtView
              ets={ets}
              mares={mares}
              names={names}
              staff={active?.role === "owner" || active?.role === "manager"}
              onSave={async (body, id) => {
                if (id) await api.patchEt(id, body);
                else await api.createEt(body);
                refreshIfLoaded(["ets", "overview"]);
              }}
              onBill={async (et) => {
                await api.charge({ memberHorseId: et.donorHorseId, presetId: "et_transfer", embryoTransferId: et.id });
                refreshIfLoaded(["ets"]);
              }}
            />
          )}
        </>
      ) : null}
      {!schema && tabReady && tab === "icsi" ? (
        <IcsiSessions
          sessions={icsi}
          mares={mares}
          clients={clients}
          onSave={async (body, id) => {
            if (id) await api.patchIcsiSession(id, body);
            else await api.createIcsiSession(body);
            refreshIfLoaded(["icsi"]);
          }}
          onDelete={async (id) => {
            await api.deleteIcsiSession(id);
            refreshIfLoaded(["icsi"]);
          }}
          onFreeze={async (id, body) => {
            await api.freezeIcsiSession(id, body);
            refreshIfLoaded(["icsi"]);
            markReady("frozen", false);
            refreshIfLoaded(["overview"]);
          }}
        />
      ) : null}
      {!schema && tab === "frozen" && !error ? (
        <FrozenEmbryos
          items={frozen}
          mares={mares}
          recips={recips}
          clients={clients}
          loading={loadingFrozen || !ready.frozen}
          inStorageCount={overview?.frozenEmbryosInStorage ?? frozen.filter((item) => item.status === "in_storage").length}
          onNeedPickers={() => {
            void fetchDataset("mares");
            void fetchDataset("recips");
          }}
          onSave={async (body, id) => {
            if (id) await api.patchFrozenEmbryo(id, body);
            else await api.createFrozenEmbryo(body);
            await fetchDataset("frozen", true);
          }}
          onTransfer={async (id, body) => {
            await api.transferFrozenEmbryo(id, body);
            await fetchDataset("frozen", true);
            refreshIfLoaded(["ets", "recips"]);
          }}
        />
      ) : null}
      {!schema && tabReady && tab === "reminders" ? (
        <RemindersView
          reminders={reminders}
          mares={mares}
          onCreate={async (body) => {
            await api.createReminder(body);
            refreshIfLoaded(["reminders", "overview"]);
          }}
          onComplete={async (id) => {
            await api.completeReminder(id);
            refreshIfLoaded(["reminders", "overview"]);
          }}
          onDismiss={async (id) => {
            await api.dismissReminder(id);
            refreshIfLoaded(["reminders", "overview"]);
          }}
        />
      ) : null}
      {!schema && tabReady && tab === "foaling-billing" ? (
        <FoalingBilling
          stableId={stableId}
          staff={active?.role === "owner" || active?.role === "manager"}
          mares={mares}
          barn={barn.items ?? []}
        />
      ) : null}
      {!schema && tabReady && tab === "foaling" ? (
        <FoalingView
          pregnancies={pregnancies}
          names={names}
          mares={mares}
          selectedId={params.get("pregnancy")}
          api={api}
          staff={active?.role === "owner" || active?.role === "manager"}
          boardView={boardView}
          foalingEvents={foalingEvents}
          foalingSchedule={foalingSchedule}
          today={today}
          onBoardView={setBoardView}
          onReload={() => refreshIfLoaded(["pregnancies", "mares", "reminders", "overview"])}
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
    </div>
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
  notice,
  boardView,
  breedingEvents,
  today,
  onBoardView,
  onDismissNotice,
  onReloadBarn,
  onEnroll,
}: {
  mares: Mare[];
  pregnancies: Pregnancy[];
  cycles: Cycle[];
  barn: { id: string; horseName: string; sex: string; status?: string; ownership?: string; clientName?: string; billingClientId?: string | null }[];
  clients: ReturnType<typeof useBarnClients>;
  notice: string;
  boardView: "list" | "calendar";
  breedingEvents: ReproCalEvent[];
  today: string;
  onBoardView: (view: "list" | "calendar") => void;
  onDismissNotice: () => void;
  onReloadBarn: () => void;
  onEnroll: (body: Record<string, unknown>) => Promise<void>;
}) {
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
      {boardView === "calendar" ? <ReproCalendar kind="breeding" events={breedingEvents} today={today} /> : (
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
          <div className="rp-field">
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
              {candidates.map((horse) => <option key={horse.id} value={horse.id}>{horse.horseName}</option>)}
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
            </div>
            {!candidates.length ? (
              <p className="rp-muted">
                {showAllMares
                  ? "No mares in this inventory are ready to enroll."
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
            <Link className="rp-row" to={`/workspace/reproduction/mares/${mare.memberHorseId}`}>
              <div>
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
              </div>
              <span className="rp-pill">{STATUS_LABEL[mare.reproductiveStatus as ReproStatus]}</span>
            </Link>
          </li>
          );
        })}
      </ul>
      </>
      )}
    </>
  );
}

function RecipView({ recips, names, ets }: { recips: Mare[]; names: Map<string, string>; ets: EmbryoTransfer[] }) {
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
                <li key={mare.id} className="rp-row">
                  <div>
                    <strong>{mare.horseName}</strong>
                    <p className="rp-muted">
                      Sync {showDay(mare.recipSyncDate)}
                      {pairing ? ` · Donor ${names.get(pairing.donorHorseId) ?? "mare"}` : ""}
                    </p>
                    <ServicePills serviceMode={mare.serviceMode} providerName={mare.providerName} locationName={mare.locationName} />
                  </div>
                  <Link className="rp-btn" to={`/workspace/reproduction/mares/${mare.memberHorseId}`}>View Mare</Link>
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
  onCreate,
  onComplete,
  onDismiss,
}: {
  reminders: Reminder[];
  mares: Mare[];
  onCreate: (body: Record<string, unknown>) => Promise<void>;
  onComplete: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}) {
  const [status, setStatus] = useState<ReminderStatus | "all">("pending");
  const [horseId, setHorseId] = useState("");
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const shown = reminders.filter((item) => status === "all" || item.status === status);
  return (
    <>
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
      <div className="rp-filters">
        <select aria-label="Reminder status" value={status} onChange={(e) => setStatus(e.target.value as ReminderStatus | "all")}>
          <option value="all">All</option>
          {Object.entries(REMINDER_STATUS_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <ul className="rp-list">
        {shown.map((item) => (
          <li key={item.id} className="rp-row">
            <div>
              <strong>{item.title}</strong>
              <p className="rp-muted">{showWhen(item.dueAt)} · {REMINDER_LABEL[item.reminderType]} · {REMINDER_STATUS_LABEL[item.status]}</p>
            </div>
            {item.status === "pending" || item.status === "sent" ? (
              <div className="rp-actions">
                <button type="button" className="rp-btn" onClick={() => void onComplete(item.id)}>Complete</button>
                <button type="button" className="rp-btn" onClick={() => void onDismiss(item.id)}>Dismiss</button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function FoalingView({
  pregnancies,
  names,
  mares,
  selectedId,
  api,
  staff,
  boardView,
  foalingEvents,
  foalingSchedule,
  today,
  onBoardView,
  onReload,
}: {
  pregnancies: Pregnancy[];
  names: Map<string, string>;
  mares: Mare[];
  selectedId: string | null;
  api: ReturnType<typeof useReproApi>;
  staff: boolean;
  boardView: "list" | "calendar";
  foalingEvents: ReproCalEvent[];
  foalingSchedule: FoalingScheduleRow[];
  today: string;
  onBoardView: (view: "list" | "calendar") => void;
  onReload: () => void;
}) {
  const [openId, setOpenId] = useState(selectedId ?? "");
  const [detail, setDetail] = useState<{ pregnancy: Pregnancy; watchLogs: WatchLog[]; foaling: Foaling | null } | null>(null);
  const [carryingHorseId, setCarryingHorseId] = useState("");
  const [conceptionDate, setConceptionDate] = useState(todayDay());
  const [stallionId, setStallionId] = useState("");
  const [stallionName, setStallionName] = useState("");
  const active = pregnancies.filter((item) => item.status === "in_foal" || item.status === "foal_watch" || item.status === "foaled");

  useEffect(() => {
    if (!openId) {
      setDetail(null);
      return;
    }
    api.pregnancy(openId).then(setDetail).catch(() => setDetail(null));
  }, [api, openId]);

  return (
    <>
      <BoardToggle view={boardView} calendarLabel="Foaling Calendar" onView={onBoardView} />
      {boardView === "calendar" ? <FoalingCalendar events={foalingEvents} schedule={foalingSchedule} today={today} /> : (
      <>
      <section className="rp-card gx-glass">
        <h2>Open a pregnancy</h2>
        <div className="rp-fields">
          <div className="rp-field">
            <label htmlFor="rp-carry">Carrying mare</label>
            <select id="rp-carry" value={carryingHorseId} onChange={(e) => setCarryingHorseId(e.target.value)}>
              <option value="">Choose mare</option>
              {mares.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
            </select>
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
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={!carryingHorseId}
          onClick={() =>
            void api.createPregnancy({
              carryingHorseId,
              conceptionDate,
              ...stallionPayload(stallionId, stallionName),
              expectedFoalingDate: expectedFoalingFrom(conceptionDate) || undefined,
            }).then(onReload)
          }
        >
          Save pregnancy
        </button>
      </section>
      <ul className="rp-list">
        {active.map((preg) => {
          const progress = gestationProgress(preg.conceptionDate, preg.expectedFoalingDate);
          const mare = mares.find((item) => item.memberHorseId === preg.carryingHorseId);
          const foaledAt = preg.foaledAt || mare?.foaledAt || "";
          const breedDates = preg.breedDates?.length ? preg.breedDates : mare?.breedDates ?? [];
          return (
            <li key={preg.id} className="rp-card gx-glass">
              <div className="rp-row">
                <div>
                  <h3>{names.get(preg.carryingHorseId) ?? "Mare"}</h3>
                  <p className="rp-muted">
                    {preg.donorHorseId ? `Genetic dam ${names.get(preg.donorHorseId) ?? "donor"} · ` : ""}
                    {actualStallionName(preg.stallionName) ? `In foal to ${actualStallionName(preg.stallionName)}` : "Stallion not set yet"} · {PREGNANCY_STATE_LABEL[preg.status]}
                  </p>
                  {breedDates.length ? <p className="rp-muted">Bred {breedDates.map((day) => formatDay(day) || showDay(day)).join(", ")}</p> : null}
                  {preg.status === "foaled" && foaledAt ? (
                    <p>Foaled {formatDay(foaledAt) || showDay(foaledAt)}</p>
                  ) : (
                    <p>Expected {showDay(preg.expectedFoalingDate)} · Foal watch {showDay(preg.foalWatchStartDate)} · Day {progress.days} of 340</p>
                  )}
                  {preg.status !== "foaled" ? <div className="rp-progress" aria-hidden="true"><span style={{ width: `${progress.pct}%` }} /></div> : null}
                </div>
                <button type="button" className="rp-btn" onClick={() => setOpenId(preg.id)}>Details</button>
              </div>
            </li>
          );
        })}
      </ul>
      {detail ? <PregnancyDetail detail={detail} api={api} staff={staff} names={names} onReload={() => { onReload(); api.pregnancy(detail.pregnancy.id).then(setDetail); }} /> : null}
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
  onReload,
}: {
  detail: { pregnancy: Pregnancy; watchLogs: WatchLog[]; foaling: Foaling | null };
  api: ReturnType<typeof useReproApi>;
  staff: boolean;
  names: Map<string, string>;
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
      <h2>Foal watch · {names.get(detail.pregnancy.carryingHorseId) ?? "Mare"}</h2>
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
