import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { StayblzLoading } from "../components/StartupLoader";
import { fmtDateTime } from "../appTime";
import AdminFeeControls from "./AdminFeeControls";
import AdminPrivateMark from "./AdminPrivateMark";
import AdminVerificationReview from "./AdminVerificationReview";
import AdminW9Review from "./AdminW9Review";
import ChallengeSubnav from "./ChallengeSubnav";
import {
  fetchAdminAuditLog,
  fetchAdminNominations,
  fetchAdminOverview,
  fetchAdminSlots,
  lockAndDisburseQuarter,
  runAdminSync,
} from "./adminApi";
import {
  ADMIN_SECTION_LABELS,
  ADMIN_SECTIONS,
  isAdminSection,
  lockConfirmPhrase,
  parseAdminBreed,
  type AdminAuditLog,
  type AdminNominationList,
  type AdminOverview,
  type AdminRead,
  type AdminSection,
  type AdminSlotList,
  type AdminSyncSource,
} from "./adminTypes";
import { fetchChallengeConfig, fetchPayoutLedger, fetchPoolSummary, fetchSlotScarcity, isAbortError } from "./api";
import { challengeUsesMock } from "./config";
import { money, moneyExact } from "./format";
import { connectStatusLabel, ownershipPill, payoutStatusLabel, STAKEHOLDER_ROLE_LABEL } from "./ownershipUi";
import { foundingStallionSlots } from "./foundingSlots";
import { quarterLabel } from "./quarter";
import type { ChallengeBreed, ChallengeConfig, PayoutLedger, PoolSummary, SlotScarcity } from "./types";
import { BREED_SHORT_LABELS, DIVISION_LABELS } from "./types";
import { w9Pill } from "./w9Ui";
import "./challenge.css";

function Unavailable({ title }: { title: string }) {
  return (
    <section className="sq-panel" aria-label={title}>
      <h2>{title}</h2>
      <p className="sq-pool-sub">This list is not available yet. The admin API is still landing, so the console can ship on its own.</p>
    </section>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <article className="sq-admin-kpi">
      <p className="sq-pool-label">{label}</p>
      <p className="sq-admin-kpi-value">{value}</p>
      {hint ? <p className="sq-pool-sub">{hint}</p> : null}
    </article>
  );
}

function overviewFromFallback(
  breed: ChallengeBreed,
  config: ChallengeConfig | null,
  slots: SlotScarcity | null,
  pool: PoolSummary | null,
): AdminOverview {
  const filled = slots?.filled ?? pool?.activeStallionSlots ?? 0;
  const cap = foundingStallionSlots(config, slots);
  return {
    breed,
    quarter: config?.activeQuarter || pool?.quarter || "",
    slotsFilled: filled,
    slotsCap: cap,
    foundingRemaining: Math.max(0, cap - filled),
    waitlist: slots?.waitlistCount ?? 0,
    renewalsDue: 0,
    foalsByStage: { weanling: 0, yearling: 0, twoYo: 0, threeYo: 0, older: 0 },
    payments: { onTime: 0, late: 0, missing: 0 },
    cashCollected: pool?.grossInflows ?? 0,
    adminReserve: pool?.adminReserve ?? 0,
    pool: pool?.bonusPool ?? 0,
    nextDeadlines: pool?.quarterEndsOn ? [{ label: "Quarter close", at: pool.quarterEndsOn }] : [],
    syncHealth: "unknown",
    syncSources: [],
  };
}

export default function AdminConsolePage() {
  const [params, setParams] = useSearchParams();
  const breed = parseAdminBreed(params.get("breed"));
  const section: AdminSection = isAdminSection(params.get("section")) ? params.get("section") as AdminSection : "overview";
  const mockMode = challengeUsesMock();

  const setParam = (key: string, value: string) => {
    const copy = new URLSearchParams(params);
    copy.set(key, value);
    if (!copy.get("breed")) copy.set("breed", breed);
    setParams(copy, { replace: true });
  };

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Stayblz Racing Challenge</p>
        <h1>
          Challenge admin
          <AdminPrivateMark />
        </h1>
        <p className="sq-lede">
          Program controls for the Supreme Q Racing Challenge. Quarter Horses and Thoroughbreds are separate programs.
          Stripe stays in test mode.
        </p>
        {mockMode ? <p className="sq-mock-pill">Mock live data</p> : null}
        <ChallengeSubnav />
        <div className="sq-breed-toggle" role="tablist" aria-label="Program">
          {(["QH", "TB"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={breed === id}
              className={`sq-tab${breed === id ? " is-on" : ""}`}
              onClick={() => setParam("breed", id)}
            >
              {id === "QH" ? "Quarter Horses" : "Thoroughbreds"}
            </button>
          ))}
        </div>
      </header>

      <div className="sq-admin-shell">
        <nav className="sq-admin-nav" aria-label="Challenge admin sections">
          {ADMIN_SECTIONS.map((id) => (
            <button
              key={id}
              type="button"
              className={`sq-admin-nav-btn${section === id ? " is-on" : ""}`}
              aria-current={section === id ? "page" : undefined}
              onClick={() => setParam("section", id)}
            >
              {ADMIN_SECTION_LABELS[id]}
            </button>
          ))}
        </nav>
        <div className="sq-admin-main">
          {section === "overview" ? <OverviewSection breed={breed} /> : null}
          {section === "settings" ? <SettingsSection breed={breed} /> : null}
          {section === "slots" ? <SlotsSection breed={breed} /> : null}
          {section === "nominations" ? <NominationsSection breed={breed} /> : null}
          {section === "verification" ? <VerificationSection breed={breed} /> : null}
          {section === "results" ? <ResultsSection breed={breed} /> : null}
          {section === "payouts" ? <PayoutsSection breed={breed} /> : null}
          {section === "tracker" ? <TrackerSection /> : null}
          {section === "activity" ? <ActivitySection breed={breed} /> : null}
        </div>
      </div>
    </div>
  );
}

function OverviewSection({ breed }: { breed: ChallengeBreed }) {
  const [overview, setOverview] = useState<AdminRead<AdminOverview> | null>(null);
  const [fallback, setFallback] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchAdminOverview(breed, controller.signal)
      .then(async (next) => {
        if (controller.signal.aborted) return;
        setOverview(next);
        if (!next.available) {
          const [config, slots, pool] = await Promise.all([
            fetchChallengeConfig(controller.signal, breed).catch(() => null),
            fetchSlotScarcity(controller.signal, breed).catch(() => null),
            fetchPoolSummary(controller.signal, undefined, breed).catch(() => null),
          ]);
          if (!controller.signal.aborted) setFallback(overviewFromFallback(breed, config, slots, pool));
        } else {
          setFallback(null);
        }
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "The overview could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [breed]);

  const data = overview?.available ? overview.data : fallback;
  if (loading && !data) return <StayblzLoading label="Loading overview…" />;
  if (error) {
    return (
      <p className="sq-error" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Unavailable title="Overview" />;

  return (
    <section aria-label="Overview">
      {!overview?.available ? (
        <p className="sq-pool-sub">Overview API is not available yet. Showing slot, pool, and fee figures from the current program reads.</p>
      ) : null}
      <div className="sq-admin-kpi-grid">
        <Kpi label="Slots filled / cap" value={`${data.slotsFilled} / ${data.slotsCap}`} />
        <Kpi label="Founding remaining" value={String(data.foundingRemaining)} />
        <Kpi label="Waitlist" value={String(data.waitlist)} />
        <Kpi label="Renewals due" value={String(data.renewalsDue)} />
        <Kpi
          label="Foals by stage"
          value={`${data.foalsByStage.weanling + data.foalsByStage.yearling + data.foalsByStage.twoYo + data.foalsByStage.threeYo + data.foalsByStage.older}`}
          hint={`W ${data.foalsByStage.weanling} · Y ${data.foalsByStage.yearling} · 2YO ${data.foalsByStage.twoYo} · 3YO ${data.foalsByStage.threeYo} · Older ${data.foalsByStage.older}`}
        />
        <Kpi
          label="Payments"
          value={`${data.payments.onTime} on time`}
          hint={`${data.payments.late} late · ${data.payments.missing} missing`}
        />
        <Kpi label="Cash collected" value={money(data.cashCollected)} />
        <Kpi label="Admin reserve" value={money(data.adminReserve)} />
        <Kpi label="Pool" value={money(data.pool)} />
        <Kpi label="Sync health" value={data.syncHealth} />
      </div>
      <section className="sq-panel">
        <h2>Next deadlines</h2>
        {data.nextDeadlines.length === 0 ? <p className="sq-pool-sub">No upcoming deadlines listed.</p> : null}
        <ul className="sq-admin-plain-list">
          {data.nextDeadlines.map((item) => (
            <li key={`${item.label}-${item.at}`}>
              <strong>{item.label}</strong> · {item.at || "Date TBA"}
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

function SettingsSection({ breed }: { breed: ChallengeBreed }) {
  const [config, setConfig] = useState<ChallengeConfig | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchChallengeConfig(controller.signal, breed)
      .then((next) => {
        if (!controller.signal.aborted) setConfig(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Program settings could not be loaded.");
      });
    return () => controller.abort();
  }, [breed]);

  return (
    <div className="sq-admin-stack">
      {error ? <p className="sq-error">{error}</p> : null}
      <AdminFeeControls breed={breed} />
      <section className="sq-panel" aria-label="Cap, late fees, and deadlines">
        <h2>Cap, late fees, and deadlines</h2>
        <p className="sq-pool-sub">
          Founding cap {config ? foundingStallionSlots(config) : "—"} · stallion enrollment {config?.uncappedStallions ? "stays open past the founding wave" : "uses the slot cap"}.
        </p>
        <p className="sq-pool-sub">Late fees, nomination deadlines, and stud-fee handicap tiers show here when the program settings API sends them.</p>
      </section>
    </div>
  );
}

function SlotsSection({ breed }: { breed: ChallengeBreed }) {
  const [data, setData] = useState<AdminRead<AdminSlotList> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchAdminSlots(breed, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Slots could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [breed]);

  if (loading && !data) return <StayblzLoading label="Loading slots…" />;
  if (error) return <p className="sq-error" role="alert">{error}</p>;
  if (!data?.available) return <Unavailable title="Slots & waitlist" />;
  const rows = [...data.data.slots, ...data.data.waitlist];

  return (
    <section className="sq-panel" aria-label="Slots and waitlist">
      <h2>Slots & waitlist</h2>
      {rows.length === 0 ? <p className="sq-pool-sub">No stallion slots or waitlist rows for {BREED_SHORT_LABELS[breed]}.</p> : null}
      <div className="sq-admin-table-wrap">
        <table className="sq-admin-table">
          <thead>
            <tr>
              <th>Slot</th>
              <th>Stallion</th>
              <th>Owner</th>
              <th>Wave</th>
              <th>Mares</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.slotId}>
                <td>{row.slotNumber || "—"}</td>
                <td>{row.stallionName}</td>
                <td>{row.ownerName}</td>
                <td>{row.wave}</td>
                <td>{row.maresBred}</td>
                <td>{row.waitlisted ? "Waitlist" : row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function NominationsSection({ breed }: { breed: ChallengeBreed }) {
  const [crop, setCrop] = useState("");
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState("");
  const [data, setData] = useState<AdminRead<AdminNominationList> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchAdminNominations(breed, { crop, stage, status }, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Nominations could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [breed, crop, stage, status]);

  if (loading && !data) return <StayblzLoading label="Loading nominations…" />;
  if (error) return <p className="sq-error" role="alert">{error}</p>;
  if (!data?.available) return <Unavailable title="Nominations & payments" />;

  return (
    <section className="sq-panel" aria-label="Nominations and payments">
      <h2>Nominations & payments</h2>
      <div className="sq-admin-filters">
        <label>
          Crop
          <input value={crop} onChange={(event) => setCrop(event.target.value)} placeholder="2025" />
        </label>
        <label>
          Stage
          <select value={stage} onChange={(event) => setStage(event.target.value)}>
            <option value="">All stages</option>
            <option value="weanling">Weanling</option>
            <option value="yearling">Yearling</option>
            <option value="2yo">2YO</option>
            <option value="3yo">3YO</option>
            <option value="4yo_plus">Older</option>
          </select>
        </label>
        <label>
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="eligible">Eligible</option>
            <option value="pending_reg">Pending registration</option>
            <option value="on_time">On time</option>
            <option value="late">Late</option>
            <option value="missing">Missing</option>
          </select>
        </label>
      </div>
      {data.data.nominations.length === 0 ? <p className="sq-pool-sub">No nominations match these filters.</p> : null}
      <div className="sq-admin-table-wrap">
        <table className="sq-admin-table">
          <thead>
            <tr>
              <th>Horse</th>
              <th>Crop</th>
              <th>Stage</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Paid / due</th>
              <th>Owner</th>
            </tr>
          </thead>
          <tbody>
            {data.data.nominations.map((row) => (
              <tr key={row.nominationId}>
                <td>{row.horseName}</td>
                <td>{row.cropYear ?? "—"}</td>
                <td>{row.stage}</td>
                <td>{row.status}</td>
                <td>{row.paymentStatus}</td>
                <td>
                  {moneyExact(row.amountPaid)} / {moneyExact(row.amountDue)}
                </td>
                <td>{row.ownerName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function VerificationSection({ breed }: { breed: ChallengeBreed }) {
  const [ledger, setLedger] = useState<PayoutLedger | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPayoutLedger(undefined, controller.signal, breed)
      .then((next) => {
        if (!controller.signal.aborted) setLedger(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLedger(null);
      });
    return () => controller.abort();
  }, [breed, reloadKey]);

  const connectRows = useMemo(() => {
    const seen = new Map<string, { name: string; status: string }>();
    for (const horse of ledger?.horses ?? []) {
      for (const item of horse.stakeholders) {
        const key = `${item.role}-${item.userId ?? item.stripeAccountId ?? horse.horseId}`;
        if (!seen.has(key)) {
          seen.set(key, {
            name: `${STAKEHOLDER_ROLE_LABEL[item.role]} · ${horse.horseName}`,
            status: item.connectStatus,
          });
        }
      }
    }
    return [...seen.values()];
  }, [ledger]);

  return (
    <div className="sq-admin-stack">
      <AdminW9Review breed={breed} onReviewed={() => setReloadKey((value) => value + 1)} />
      <AdminVerificationReview breed={breed} onReviewed={() => setReloadKey((value) => value + 1)} />
      <section className="sq-panel" aria-label="Stripe Connect status">
        <h2>Stripe Connect status</h2>
        <p className="sq-pool-sub">Challenge Connect stays in Stripe test mode. Awards stay held until Connect is ready.</p>
        {connectRows.length === 0 ? <p className="sq-pool-sub">No Connect rows on this program ledger yet.</p> : null}
        <ul className="sq-admin-plain-list">
          {connectRows.map((row) => (
            <li key={row.name}>
              <strong>{row.name}</strong> · {connectStatusLabel(row.status)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ResultsSection({ breed }: { breed: ChallengeBreed }) {
  const [overview, setOverview] = useState<AdminRead<AdminOverview> | null>(null);
  const [sources, setSources] = useState<AdminSyncSource[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = (signal?: AbortSignal) => {
    fetchAdminOverview(breed, signal)
      .then((next) => {
        if (signal?.aborted) return;
        setOverview(next);
        setSources(next.available ? next.data.syncSources : []);
      })
      .catch((reason) => {
        if (isAbortError(reason, signal)) return;
        setError(reason instanceof Error ? reason.message : "Sync status could not be loaded.");
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setNote("");
    load(controller.signal);
    return () => controller.abort();
  }, [breed]);

  const run = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const result = await runAdminSync(breed);
      if (!result.available) {
        setNote("Run sync is not available yet.");
        return;
      }
      setSources(result.data.sources);
      setNote("Sync started.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sync could not be started.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sq-panel" aria-label="Results sync">
      <h2>Results</h2>
      <p className="sq-pool-sub">Sync status for each results source on the {BREED_SHORT_LABELS[breed]} program.</p>
      {error ? <p className="sq-error">{error}</p> : null}
      {note ? <p className="sq-live-status">{note}</p> : null}
      {!overview ? <StayblzLoading label="Loading sync status…" /> : null}
      {overview && !overview.available && sources.length === 0 ? (
        <p className="sq-pool-sub">Sync status is not available yet.</p>
      ) : null}
      <ul className="sq-admin-plain-list">
        {sources.map((source) => (
          <li key={source.source}>
            <strong>{source.source}</strong> · {source.status}
            {source.lastRunAt ? ` · ${fmtDateTime(source.lastRunAt)}` : ""}
            {source.detail ? ` · ${source.detail}` : ""}
          </li>
        ))}
      </ul>
      <button type="button" className="sq-primary" disabled={busy} onClick={() => void run()}>
        {busy ? "Running sync…" : "Run sync now"}
      </button>
    </section>
  );
}

function PayoutsSection({ breed }: { breed: ChallengeBreed }) {
  const [ledger, setLedger] = useState<PayoutLedger | null>(null);
  const [quarter, setQuarter] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchPayoutLedger(undefined, controller.signal, breed), fetchChallengeConfig(controller.signal, breed)])
      .then(([nextLedger, config]) => {
        if (controller.signal.aborted) return;
        setLedger(nextLedger);
        setQuarter(config.activeQuarter || nextLedger.quarter);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Standings could not be loaded.");
      });
    return () => controller.abort();
  }, [breed]);

  const phrase = lockConfirmPhrase(breed, quarter);
  const canLock = typed.trim() === phrase;

  const lock = async () => {
    if (!canLock) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const result = await lockAndDisburseQuarter(breed, quarter);
      setNote(`Quarter ${quarterLabel(result.quarter)} is ${result.phase}.`);
      setTyped("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The quarter could not be locked.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sq-admin-stack">
      <section className="sq-panel" aria-label="Preview standings">
        <h2>Preview standings</h2>
        <p className="sq-pool-sub">Review projected awards before locking {BREED_SHORT_LABELS[breed]} {quarter ? quarterLabel(quarter) : ""}.</p>
        {error ? <p className="sq-error">{error}</p> : null}
        {!ledger && !error ? <StayblzLoading label="Loading standings…" /> : null}
        {ledger?.horses.length === 0 ? <p className="sq-pool-sub">No horses on this program ledger yet.</p> : null}
        <ol className="sq-rows">
          {(ledger?.horses ?? []).map((horse) => (
            <li key={horse.payoutId || horse.horseId} className="sq-admin-standing">
              <strong>
                {horse.horseName} · {DIVISION_LABELS[horse.division]}
              </strong>
              <p className="sq-pool-sub">
                Projected {moneyExact(horse.projectedAmount)} · {payoutStatusLabel(horse.payoutStatus)}
              </p>
              <div className="sq-pill-row">
                {horse.stakeholders.slice(0, 3).map((item) => {
                  const pill = ownershipPill(item.ownershipStatus);
                  return (
                    <span key={`${horse.horseId}-${item.role}`} className={`sq-pill sq-pill-${pill.tone}`}>
                      {STAKEHOLDER_ROLE_LABEL[item.role]} · {pill.text}
                    </span>
                  );
                })}
                {horse.stakeholders[0] ? (
                  <span className={`sq-pill sq-pill-${w9Pill(horse.stakeholders[0].w9Status).tone}`}>
                    {w9Pill(horse.stakeholders[0].w9Status).text}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="sq-panel" aria-label="Lock and disburse">
        <h2>Lock and disburse</h2>
        <p className="sq-pool-sub">
          Type <strong>{phrase}</strong> to lock this program quarter and start test-mode disbursement. Stripe stays in test mode.
        </p>
        {note ? <p className="sq-live-status">{note}</p> : null}
        <label className="sq-admin-confirm">
          Confirmation
          <input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <button type="button" className="sq-primary" disabled={!canLock || busy} onClick={() => void lock()}>
          {busy ? "Locking…" : "Lock and disburse"}
        </button>
      </section>
    </div>
  );
}

function TrackerSection() {
  return (
    <section className="sq-panel" aria-label="Master Tracker">
      <h2>Master Tracker</h2>
      <p className="sq-pool-sub">The program forecast is coming next. This card will open the Master Tracker when that view is ready.</p>
      <Link className="sq-choice" to="/challenge/admin?section=tracker">
        Forecast coming next
      </Link>
    </section>
  );
}

function ActivitySection({ breed }: { breed: ChallengeBreed }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminRead<AdminAuditLog> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const pageSize = 20;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchAdminAuditLog(breed, page, pageSize, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "The activity log could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [breed, page]);

  if (loading && !data) return <StayblzLoading label="Loading activity…" />;
  if (error) return <p className="sq-error" role="alert">{error}</p>;
  if (!data?.available) return <Unavailable title="Activity log" />;

  const pages = Math.max(1, Math.ceil(data.data.total / data.data.pageSize));

  return (
    <section className="sq-panel" aria-label="Activity log">
      <h2>Activity log</h2>
      {data.data.events.length === 0 ? <p className="sq-pool-sub">No activity recorded for this program yet.</p> : null}
      <div className="sq-admin-table-wrap">
        <table className="sq-admin-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {data.data.events.map((row) => (
              <tr key={row.id}>
                <td>{row.at ? fmtDateTime(row.at) : "—"}</td>
                <td>{row.actor}</td>
                <td>{row.action}</td>
                <td>{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sq-choice-row">
        <button type="button" className="sq-choice" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
          Previous
        </button>
        <span className="sq-pool-sub">
          Page {page} of {pages}
        </span>
        <button type="button" className="sq-choice" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
