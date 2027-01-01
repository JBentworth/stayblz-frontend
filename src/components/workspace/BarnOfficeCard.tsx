import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { useWorkspace } from "../../workspace";
import { money } from "../billing/billingApi";
import AnnaAvatar from "../billing/stable/AnnaAvatar";
import {
  useStableBilling,
  type AnnaStatus,
  type StableOverviewData,
} from "../billing/stable/stableBillingApi";
import { last30NetCents } from "../billing/stable/collectedTotals";
import "./barn-office-card.css";

const ASK_ANNA = "/workspace/billing?anna=1";
const OFFICE = "/workspace/billing";

type LoadState = {
  overview: StableOverviewData | null;
  anna: AnnaStatus | null;
  net30: number | null;
  blocked: boolean;
  ready: boolean;
};

const EMPTY: LoadState = { overview: null, anna: null, net30: null, blocked: false, ready: false };

function denied(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function hasBillingActivity(data: StableOverviewData | null) {
  if (!data) return false;
  const invoices = data.invoices;
  return (
    data.clients > 0 ||
    (invoices?.paid30 ?? 0) > 0 ||
    (invoices?.open ?? 0) > 0 ||
    (invoices?.overdue ?? 0) > 0 ||
    (invoices?.drafts ?? 0) > 0 ||
    (data.charges?.unbilled ?? 0) > 0 ||
    (data.recentPayments?.length ?? 0) > 0
  );
}

function setupComplete(checklist: AnnaStatus["checklist"] | undefined) {
  return !!checklist && checklist.total > 0 && checklist.done >= checklist.total;
}

function nextStep(checklist: AnnaStatus["checklist"] | undefined) {
  return checklist?.steps.find((step) => !step.done) ?? null;
}

function payoutsLabel(data: StableOverviewData | null) {
  if (!data?.merchant) return "Setup";
  if (data.merchant.status === "active" && data.merchant.payouts_enabled !== false) return "Live";
  if (data.merchant.status === "restricted") return "Hold";
  return "Setup";
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="bo-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

/** Visual Barn Office card for the workspace dashboard. Staff only, and only when Anna is on. */
export default function BarnOfficeCard() {
  const flags = useFeatures();
  const { active } = useWorkspace();
  const billing = useStableBilling();
  const staff = active?.role === "owner" || active?.role === "manager";
  const [state, setState] = useState<LoadState>(EMPTY);

  useEffect(() => {
    if (!flags.barnAssistant || !staff || !billing.stableId) {
      setState(EMPTY);
      return;
    }
    const controller = new AbortController();
    setState(EMPTY);
    Promise.allSettled([billing.overview(controller.signal), billing.annaStatus(), billing.payments()]).then(([overviewResult, annaResult, paymentsResult]) => {
      if (controller.signal.aborted) return;
      const overviewDenied = overviewResult.status === "rejected" && denied(overviewResult.reason);
      const annaDenied = annaResult.status === "rejected" && denied(annaResult.reason);
      if (overviewDenied || annaDenied) {
        setState({ overview: null, anna: null, net30: null, blocked: true, ready: true });
        return;
      }
      const payments = paymentsResult.status === "fulfilled" && Array.isArray(paymentsResult.value.payments) ? paymentsResult.value.payments : null;
      setState({
        overview: overviewResult.status === "fulfilled" ? overviewResult.value : null,
        anna: annaResult.status === "fulfilled" ? annaResult.value : null,
        net30: payments && payments.length ? last30NetCents(payments) : null,
        blocked: false,
        ready: true,
      });
    });
    return () => controller.abort();
  }, [billing, flags.barnAssistant, staff]);

  if (!flags.barnAssistant || !staff || !active) return null;
  if (state.blocked) return null;

  const checklist = state.anna?.checklist;
  const done = checklist?.done ?? 0;
  const total = checklist?.total ?? 0;
  const complete = setupComplete(checklist);
  const activeBarn = complete || hasBillingActivity(state.overview);
  const upcoming = nextStep(checklist);
  const progress = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const pill = !state.ready ? "…" : activeBarn ? "Live" : total > 0 ? `Setup ${done}/${total}` : "Setup";
  const invoices = state.overview?.invoices;

  return (
    <section className="bo-card gx-glass" aria-labelledby="bo-card-title" data-state={activeBarn ? "active" : "setup"}>
      <header className="bo-head">
        <div className="bo-id">
          <AnnaAvatar size={44} />
          <div className="bo-id-copy">
            <h2 id="bo-card-title">Barn Office</h2>
            <span className={`bo-pill${activeBarn ? " is-live" : ""}`}>{pill}</span>
          </div>
        </div>
        <div className="bo-actions">
          <Link className="bo-btn is-primary" to={ASK_ANNA}>
            Ask Anna
          </Link>
          <Link className="bo-btn" to={OFFICE}>
            Open Office
          </Link>
        </div>
      </header>

      {!state.ready ? (
        <div className="bo-skel" role="status" aria-label="Loading Barn Office">
          <span />
          <span />
        </div>
      ) : activeBarn ? (
        <div className="bo-kpis" aria-label="Barn Office totals">
          <Link className="bo-kpi" to={OFFICE}>
            <span className="bo-kpi-label">Net to barn (Month)</span>
            <strong>{state.net30 != null ? money(state.net30) : invoices ? money(invoices.paid30) : "—"}</strong>
          </Link>
          <Link className="bo-kpi" to="/workspace/billing/invoices">
            <span className="bo-kpi-label">Open / Overdue</span>
            <strong>
              {invoices ? `${invoices.open} / ${invoices.overdue}` : "—"}
            </strong>
          </Link>
          <Link className="bo-kpi" to="/workspace/billing/invoices?status=draft">
            <span className="bo-kpi-label">Drafts to send</span>
            <strong>{invoices ? invoices.drafts : "—"}</strong>
          </Link>
          {flags.quickbooksImport ? (
            <Link className="bo-kpi" to="/workspace/billing/import">
              <span className="bo-kpi-label">QuickBooks</span>
              <strong className="bo-chip">Import</strong>
            </Link>
          ) : (
            <Link className="bo-kpi" to="/workspace/billing/payouts">
              <span className="bo-kpi-label">Payouts</span>
              <strong className="bo-chip">{payoutsLabel(state.overview)}</strong>
            </Link>
          )}
        </div>
      ) : (
        <>
          {total > 0 ? (
            <div className="bo-progress">
              <div className="bo-progress-meta">
                <span>
                  {done} of {total} ready
                </span>
                {upcoming ? (
                  <Link className="bo-next" to={upcoming.path || OFFICE}>
                    {upcoming.label}
                  </Link>
                ) : null}
              </div>
              <div
                className="bo-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
                aria-label={`${done} of ${total} ready`}
              >
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>
          ) : null}
          <div className="bo-tiles">
            <Link className="bo-tile" to={ASK_ANNA}>
              <Icon>
                <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </Icon>
              <strong>Anna AI</strong>
              <small>Chat & voice billing</small>
            </Link>
            {flags.quickbooksImport ? (
              <Link className="bo-tile" to="/workspace/billing/import">
                <Icon>
                  <path d="M4 7h16v12H4z" />
                  <path d="M8 7V5h8v2" />
                  <path d="M8 12h8" />
                </Icon>
                <strong>QuickBooks</strong>
                <small>Import in minutes</small>
              </Link>
            ) : null}
            <Link className="bo-tile" to="/workspace/billing/settings">
              <Icon>
                <rect x="4" y="5" width="16" height="15" rx="2" />
                <path d="M8 3v4M16 3v4M4 10h16" />
              </Icon>
              <strong>Auto Billing</strong>
              <small>Day rates & schedules</small>
            </Link>
            <Link className="bo-tile" to="/workspace/billing/statements">
              <Icon>
                <path d="M7 3h8l4 4v14H7z" />
                <path d="M15 3v4h4" />
                <path d="M10 12h6M10 16h4" />
              </Icon>
              <strong>Owner Statements</strong>
              <small>Fees & one-tap pay</small>
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
