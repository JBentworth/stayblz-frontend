import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useWorkspace } from "../workspace";
import SectionNav from "../components/SectionNav";
import TestModeNotice from "../components/billing/TestModeNotice";
import { useLoad } from "../components/billing/useLoad";
import { useStableBilling, type StableOverviewData } from "../components/billing/stable/stableBillingApi";
import ConnectReadinessCard from "../components/billing/stable/ConnectReadinessCard";
import FinanceDashboard from "../components/billing/stable/FinanceDashboard";
import StableInvoices from "../components/billing/stable/StableInvoices";
import InvoiceEditor from "../components/billing/stable/InvoiceEditor";
import StableInvoiceDetail from "../components/billing/stable/StableInvoiceDetail";
import StableCharges from "../components/billing/stable/StableCharges";
import StableClients from "../components/billing/stable/StableClients";
import ClientDetail from "../components/billing/stable/ClientDetail";
import StablePayouts from "../components/billing/stable/StablePayouts";
import StableSetup from "../components/billing/stable/StableSetup";
import BankProfit from "../components/billing/stable/BankProfit";
import QuickbooksImport from "../components/billing/stable/QuickbooksImport";
import QuickbooksImportEntry from "../components/billing/stable/QuickbooksImportEntry";
import { QB_IMPORT_PATH } from "../components/billing/stable/quickbooksImportPreview";
import BarnBillingExtras from "../components/billing/stable/BarnBillingExtras";
import HorseStatement from "./HorseStatement";
import { loadLiveFeatures, useFeatureGate, useFeatures } from "../features/flags";
import { billingOverviewVisitKey, peekVisit, rememberVisit } from "../visitCache";
import "../components/billing/billing.css";

const SECTIONS = [
  { to: "/workspace/billing", label: "Overview", highlight: "billing" },
  // Clients second (user, 2026-12-01): it's what Barn office users open most.
  { to: "/workspace/billing/clients", label: "Clients", highlight: "clients" },
  { to: "/workspace/billing/invoices", label: "Invoices", highlight: "invoices" },
  { to: "/workspace/billing/charges", label: "Charges", highlight: "charges" },
  { to: "/workspace/billing/payouts", label: "Payouts", highlight: "payouts" },
  { to: "/workspace/billing/settings", label: "Settings", highlight: "settings" },
];

function BooksSkeleton() {
  return (
    <div className="bl-books-skel" role="status" aria-label="Loading your books">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

function ClientRoute() {
  const { id = "" } = useParams();
  return <ClientDetail key={id} id={id} />;
}

function InvoiceRoute({ fees, merchant, role }: { fees?: Parameters<typeof StableInvoiceDetail>[0]["fees"]; merchant?: Parameters<typeof StableInvoiceDetail>[0]["merchant"]; role?: string }) {
  const { id = "" } = useParams();
  return <StableInvoiceDetail key={id} id={id} fees={fees} merchant={merchant} role={role} />;
}

function StatementsRoute() {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <p className="bl-muted" role="status">Loading Barn Office…</p>;
  if (!flags.barnAssistant) return <Navigate to="/workspace/billing" replace />;
  return <HorseStatement />;
}

/** Nested Barn office pages use the section name so the Back chip can stay "Barn office". */
function barnOfficeTitle(pathname: string) {
  if (pathname.startsWith("/workspace/billing/invoices/new")) return "New invoice";
  if (/^\/workspace\/billing\/invoices\/.+/.test(pathname)) return "Invoice";
  if (pathname.startsWith("/workspace/billing/invoices")) return "Invoices";
  if (/^\/workspace\/billing\/clients\/.+/.test(pathname)) return "Client";
  if (pathname.startsWith("/workspace/billing/clients")) return "Clients";
  if (pathname.startsWith("/workspace/billing/charges")) return "Charges";
  if (pathname.startsWith("/workspace/billing/payouts")) return "Payouts";
  if (pathname.startsWith("/workspace/billing/settings")) return "Settings";
  if (pathname.startsWith("/workspace/billing/bank")) return "Bank & profitability";
  if (pathname.startsWith("/workspace/billing/statements")) return "Owner statements";
  if (pathname.startsWith("/workspace/billing/import")) return "Move invoices over";
  return "Barn billing";
}

function ImportRoute() {
  const flags = useFeatures();
  const [liveReady, setLiveReady] = useState(false);
  const [liveOn, setLiveOn] = useState(false);
  useEffect(() => {
    let live = true;
    void loadLiveFeatures().then((next) => {
      if (!live) return;
      setLiveOn(next.quickbooksImport);
      setLiveReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  if (flags.quickbooksImport || liveOn) return <QuickbooksImport />;
  if (!liveReady) return <p className="bl-muted" role="status">Loading Barn Office…</p>;
  return <Navigate to="/workspace/billing" replace />;
}

function OverviewIndex({
  data,
  overviewError,
  role,
  merchant,
  fallbackReady,
  barnAssistant,
  quickbooksImport,
}: {
  data: StableOverviewData | null;
  overviewError: string;
  role?: string;
  merchant: Parameters<typeof ConnectReadinessCard>[0]["fallbackMerchant"];
  fallbackReady: boolean;
  barnAssistant: boolean;
  quickbooksImport: boolean;
}) {
  const { hash } = useLocation();
  if (hash === "#quickbooks") return <Navigate to={QB_IMPORT_PATH} replace />;
  const noInvoicesYet = !!data && (data.invoices?.open ?? 0) === 0 && (data.invoices?.drafts ?? 0) === 0;
  return (
    <>
      {quickbooksImport && noInvoicesYet ? <QuickbooksImportEntry /> : null}
      {data ? <FinanceDashboard data={data} /> : !overviewError ? <BooksSkeleton /> : null}
      {quickbooksImport && !noInvoicesYet ? <QuickbooksImportEntry /> : null}
      <details className="bl-card gx-glass">
        <summary>Setup checklist</summary>
        <ConnectReadinessCard role={role} fallbackMerchant={merchant} fallbackReady={fallbackReady} />
        {barnAssistant ? <BarnBillingExtras /> : null}
      </details>
    </>
  );
}

/**
 * Stable billing ("Barn office"): bill owners for training, board and vet work, split by owner shares,
 * get paid by card or bank transfer through a link, record cash and cheques, pay out to the stable's bank.
 * Owners and managers only; the API checks it again on every request.
 */
export default function StableBilling() {
  const { active, stables, select } = useWorkspace();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const billing = useStableBilling();
  const flags = useFeatures();
  const bankOn = flags.bankLink;
  const sections = bankOn ? [...SECTIONS, { to: "/workspace/billing/bank", label: "Bank & profitability" }] : SECTIONS;
  const allowed = active?.role === "owner" || active?.role === "manager";
  const overviewKey = billingOverviewVisitKey(billing.stableId);
  const overview = useLoad(
    () =>
      allowed
        ? billing.overview().then((body) => {
            rememberVisit(overviewKey, body);
            return body;
          })
        : Promise.resolve(null),
    [billing.stableId, allowed, overviewKey],
    () => (allowed ? peekVisit(overviewKey) ?? null : null),
  );

  // Links from alerts carry ?stable=<id>: open that stable if it's one of yours.
  const wanted = params.get("stable");
  useEffect(() => {
    if (wanted && wanted !== active?.id && stables.some((s) => s.id === wanted)) select(wanted);
  }, [wanted, active?.id, stables, select]);

  if (!allowed)
    return (
      <section className="bl-card gx-glass" role="note">
          <h1>Barn billing</h1>
        <p className="bl-muted">Barn billing for {active?.name ?? "this stable"} is for its owner and managers. Ask them if you need an invoice or a receipt.</p>
        <Link className="btn btn-quiet" to="/workspace">
          Workspace overview
        </Link>
      </section>
    );

  const data = overview.data;
  const invoiceDetail = /^\/workspace\/billing\/invoices\/(?!new$).+/.test(pathname);
  return (
    <div className={`bl-page${invoiceDetail ? " is-invoice-detail" : ""}`}>
      <header className="bl-head">
        <div>
          <span className="bl-kicker is-slate">{active?.name?.toUpperCase()} · BILLING</span>
          <h1>{barnOfficeTitle(pathname)}</h1>
          {!invoiceDetail && <p>Bill owners, get paid by card or bank, and keep every charge in one place. Your own Stayblz plans are on <Link to="/billing">My bills & plans</Link>.</p>}
        </div>
        <div className="bl-head-actions">
          {invoiceDetail ? (
            <Link className="btn btn-quiet" to="/workspace/billing/invoices">
              All invoices
            </Link>
          ) : (
            <>
              <Link className="btn btn-quiet" to="/workspace/billing/charges">
                Add charges
              </Link>
              {!pathname.startsWith("/workspace/billing/invoices/new") && pathname !== "/workspace/billing/invoices" && (
                <Link className="btn bl-cta" to="/workspace/billing/invoices/new">
                  New invoice
                </Link>
              )}
            </>
          )}
        </div>
      </header>
      <SectionNav label="Billing sections" links={sections} />
      {flags.barnAssistant && !invoiceDetail ? (
        <div className="anna-help">
          <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
            Ask Anna
          </button>
        </div>
      ) : null}
      <TestModeNotice />
      {overview.error && !data && (
        <div className="bl-card gx-glass" role="alert">
          <p className="bl-error">{overview.error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void overview.reload()}>
            Try again
          </button>
        </div>
      )}
      <Routes>
        <Route
          index
          element={
            <OverviewIndex
              data={data}
              overviewError={overview.error}
              role={data?.role ?? active?.role}
              merchant={data?.merchant ?? null}
              fallbackReady={!!data}
              barnAssistant={flags.barnAssistant}
              quickbooksImport={flags.quickbooksImport}
            />
          }
        />
        <Route path="import" element={<ImportRoute />} />
        <Route path="invoices" element={<StableInvoices />} />
        <Route path="invoices/new" element={<InvoiceEditor />} />
        <Route path="invoices/:id" element={<InvoiceRoute fees={data?.settings?.fees} merchant={data?.merchant} role={data?.role ?? active?.role} />} />
        <Route path="charges" element={<StableCharges />} />
        <Route path="clients" element={<StableClients />} />
        <Route path="clients/:id" element={<ClientRoute />} />
        <Route
          path="payouts"
          element={
            <>
              <ConnectReadinessCard role={data?.role ?? active?.role} fallbackMerchant={data?.merchant ?? null} fallbackReady={!!data} />
              <StablePayouts role={active?.role ?? "member"} hasPayoutBank={!!data?.merchant?.payout?.last4} merchant={data?.merchant ?? null} />
            </>
          }
        />
        <Route path="settings" element={<StableSetup role={active?.role ?? "member"} onSaved={() => void overview.reload()} />} />
        <Route path="statements" element={<StatementsRoute />} />
        <Route path="statements/:horseId" element={<StatementsRoute />} />
        {bankOn ? <Route path="bank" element={<BankProfit />} /> : null}
        <Route path="*" element={<Navigate to="/workspace/billing" replace />} />
      </Routes>
    </div>
  );
}
