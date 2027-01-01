import { useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useWorkspace } from "../workspace";
import SectionNav from "../components/SectionNav";
import TestModeNotice from "../components/billing/TestModeNotice";
import { useLoad } from "../components/billing/useLoad";
import { useStableBilling, type StableOverviewData } from "../components/billing/stable/stableBillingApi";
import ConnectReadinessCard from "../components/billing/stable/ConnectReadinessCard";
import FinanceDashboard from "../components/billing/stable/FinanceDashboard";
import StableInvoices from "../components/billing/stable/StableInvoices";
import AgingReport from "../components/billing/stable/AgingReport";
import InvoiceEditor from "../components/billing/stable/InvoiceEditor";
import StableInvoiceDetail from "../components/billing/stable/StableInvoiceDetail";
import StableCharges from "../components/billing/stable/StableCharges";
import StableClients from "../components/billing/stable/StableClients";
import ClientDetail from "../components/billing/stable/ClientDetail";
import StablePayouts from "../components/billing/stable/StablePayouts";
import StableSetup from "../components/billing/stable/StableSetup";
import { TextingSettings, useSmsSelfServe } from "../components/billing/stable/TurnOnTexting";
import BankProfit from "../components/billing/stable/BankProfit";
import QuickbooksImport from "../components/billing/stable/QuickbooksImport";
import QuickbooksImportEntry from "../components/billing/stable/QuickbooksImportEntry";
import { QB_IMPORT_PATH } from "../components/billing/stable/quickbooksImportPreview";
import BarnBillingExtras from "../components/billing/stable/BarnBillingExtras";
import HorseStatement from "./HorseStatement";
import HorsePnl from "../components/billing/stable/HorsePnl";
import { useFeatureGate } from "../features/flags";
import { billingOverviewVisitKey, peekVisit, rememberVisit } from "../visitCache";
import "../components/billing/billing.css";
import "../components/billing/stable/anna.css";

const SECTIONS = [
  { to: "/workspace/billing", label: "Overview", highlight: "billing" },
  // Clients second (user, 2026-12-01): it's what Barn office users open most.
  { to: "/workspace/billing/clients", label: "Clients", highlight: "clients" },
  { to: "/workspace/billing/invoices", label: "Invoices", highlight: "invoices" },
  { to: "/workspace/billing/aging", label: "Aging", highlight: "aging" },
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

function InvoiceRoute({ merchant, merchantKnown, role }: { merchant?: Parameters<typeof StableInvoiceDetail>[0]["merchant"]; merchantKnown?: boolean; role?: string }) {
  const { id = "" } = useParams();
  return <StableInvoiceDetail key={id} id={id} merchant={merchant} merchantKnown={merchantKnown} role={role} />;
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
  if (pathname.startsWith("/workspace/billing/aging")) return "Aging";
  if (pathname.startsWith("/workspace/billing/invoices")) return "Invoices";
  if (/^\/workspace\/billing\/clients\/.+/.test(pathname)) return "Client";
  if (pathname.startsWith("/workspace/billing/clients")) return "Clients";
  if (pathname.startsWith("/workspace/billing/charges")) return "Charges";
  if (pathname.startsWith("/workspace/billing/payouts")) return "Payouts";
  if (pathname.startsWith("/workspace/billing/settings")) return "Settings";
  if (pathname.startsWith("/workspace/billing/bank")) return "Expenses & profit";
  if (pathname.startsWith("/workspace/billing/statements")) return "Owner statements";
  if (pathname.startsWith("/workspace/billing/pnl")) return "Horse profit";
  if (pathname.startsWith("/workspace/billing/import")) return "Move invoices over";
  return "Barn office";
}

function barnOfficeLead(pathname: string) {
  if (pathname.startsWith("/workspace/billing/invoices/new")) return "Make a bill for a client.";
  if (/^\/workspace\/billing\/invoices\/.+/.test(pathname)) return "Review this invoice, record a payment, or send it.";
  if (pathname.startsWith("/workspace/billing/aging")) return "Open balances by how late they are.";
  if (pathname.startsWith("/workspace/billing/invoices")) return "Find a bill, send a draft, or record a payment.";
  if (pathname.startsWith("/workspace/billing/clients")) return "People you bill, and what they still owe.";
  if (pathname.startsWith("/workspace/billing/charges")) return "Work waiting to go on an invoice.";
  if (pathname.startsWith("/workspace/billing/payouts")) return "Money ready to move to the barn bank.";
  if (pathname.startsWith("/workspace/billing/settings")) return "Payment setup and invoice defaults.";
  if (pathname.startsWith("/workspace/billing/bank")) return "";
  if (pathname.startsWith("/workspace/billing/pnl")) return "Profit and loss for each horse: income, expenses and net.";
  if (pathname.startsWith("/workspace/billing/import")) return "Bring open invoices over from QuickBooks or Google Sheets.";
  return "See who owes you, what's overdue, and what to do next.";
}

function SettingsTexting({ role, stableId }: { role: string; stableId: string }) {
  const { flags } = useFeatureGate();
  const on = flags.sms && flags.smsSelfServeNumbers;
  const texting = useSmsSelfServe(stableId, on);
  if (!on || !texting.ready) return null;
  return <TextingSettings stableId={stableId} role={role} status={texting.status} onChanged={texting.setStatus} />;
}

function ImportRoute() {
  const { flags, ready } = useFeatureGate();
  if (!ready) return <p className="bl-muted" role="status">Loading Barn Office…</p>;
  if (!flags.quickbooksImport) return <Navigate to="/workspace/billing" replace />;
  return <QuickbooksImport />;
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
  return (
    <>
      {data ? <FinanceDashboard data={data} /> : !overviewError ? <BooksSkeleton /> : null}
      {quickbooksImport ? <QuickbooksImportEntry /> : null}
      {barnAssistant ? <BarnBillingExtras /> : null}
      <details className="bl-card gx-glass">
        <summary>Setup checklist</summary>
        <ConnectReadinessCard role={role} fallbackMerchant={merchant} fallbackReady={fallbackReady} />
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
  const { flags, ready: flagsReady } = useFeatureGate();
  const bankOn = flags.bankLink;
  const sections = [
    ...SECTIONS,
    ...(flags.barnAssistant ? [{ to: "/workspace/billing/pnl", label: "Horse profit" }] : []),
    ...(bankOn ? [{ to: "/workspace/billing/bank", label: "Expenses & profit" }] : []),
  ];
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
          <h1>Barn office</h1>
        <p className="bl-muted">Barn office for {active?.name ?? "this stable"} is for its owner and managers. Ask them if you need an invoice or a receipt.</p>
        <Link className="btn btn-quiet" to="/workspace">
          Workspace overview
        </Link>
      </section>
    );

  const data = overview.data;
  const invoiceDetail = /^\/workspace\/billing\/invoices\/(?!new$).+/.test(pathname);
  const newInvoice = pathname.startsWith("/workspace/billing/invoices/new");
  const clientDetail = /^\/workspace\/billing\/clients\/.+/.test(pathname);
  const compactHead = invoiceDetail || newInvoice || clientDetail;
  const horseProfit = pathname.startsWith("/workspace/billing/pnl");
  const hideHeaderActions =
    pathname === "/workspace/billing" ||
    pathname === "/workspace/billing/" ||
    pathname === "/workspace/billing/invoices" ||
    pathname === "/workspace/billing/aging" ||
    newInvoice;
  return (
    <div className={`bl-page${invoiceDetail ? " is-invoice-detail" : ""}${compactHead ? " is-compact-head" : ""}${pathname.startsWith("/workspace/billing/pnl") ? " is-pnl" : ""}`}>
      <header className="bl-head">
        <div>
          <span className="bl-kicker is-slate">{active?.name?.toUpperCase()} · BARN OFFICE</span>
          <h1>{barnOfficeTitle(pathname)}</h1>
          {!compactHead && (
            <p>
              {barnOfficeLead(pathname) ? `${barnOfficeLead(pathname)} ` : null}Your own Stayblz plans are on <Link to="/billing">My bills & plans</Link>.
            </p>
          )}
        </div>
        {invoiceDetail || newInvoice ? (
          <div className="bl-head-actions">
            <Link className="btn btn-quiet" to="/workspace/billing/invoices">
              All invoices
            </Link>
          </div>
        ) : clientDetail ? (
          <div className="bl-head-actions">
            <Link className="btn btn-quiet" to="/workspace/billing/clients">
              All clients
            </Link>
          </div>
        ) : !hideHeaderActions ? (
          <div className="bl-head-actions">
            {horseProfit && flags.barnAssistant ? (
              <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
                Ask Anna
              </button>
            ) : null}
            <Link className="btn btn-quiet" to="/workspace/billing/charges">
              Add charges
            </Link>
            <Link className="btn bl-cta" to="/workspace/billing/invoices/new">
              New invoice
            </Link>
          </div>
        ) : null}
      </header>
      <SectionNav label="Billing sections" links={sections} />
      {flags.barnAssistant && !compactHead && !horseProfit && pathname !== "/workspace/billing" && pathname !== "/workspace/billing/" && pathname !== "/workspace/billing/invoices" ? (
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
        <Route path="aging" element={<AgingReport />} />
        <Route path="invoices/new" element={<InvoiceEditor />} />
        <Route path="invoices/:id" element={<InvoiceRoute merchant={data?.merchant} merchantKnown={data != null} role={data?.role ?? active?.role} />} />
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
        <Route
          path="settings"
          element={
            <>
              <SettingsTexting role={active?.role ?? "member"} stableId={active?.id ?? ""} />
              <StableSetup role={active?.role ?? "member"} onSaved={() => void overview.reload()} />
            </>
          }
        />
        <Route
          path="pnl"
          element={
            !flagsReady ? (
              <p className="bl-muted" role="status">Loading Barn Office…</p>
            ) : flags.barnAssistant ? (
              <HorsePnl />
            ) : (
              <Navigate to="/workspace/billing" replace />
            )
          }
        />
        <Route
          path="pnl/horses/:horseId"
          element={
            !flagsReady ? (
              <p className="bl-muted" role="status">Loading Barn Office…</p>
            ) : flags.barnAssistant ? (
              <HorsePnl />
            ) : (
              <Navigate to="/workspace/billing" replace />
            )
          }
        />
        <Route
          path="pnl/owners/:ownerId"
          element={
            !flagsReady ? (
              <p className="bl-muted" role="status">Loading Barn Office…</p>
            ) : flags.barnAssistant ? (
              <HorsePnl />
            ) : (
              <Navigate to="/workspace/billing" replace />
            )
          }
        />
        <Route path="statements" element={<StatementsRoute />} />
        <Route path="statements/:horseId" element={<StatementsRoute />} />
        {bankOn ? <Route path="bank" element={<BankProfit />} /> : flagsReady ? null : <Route path="bank" element={<p className="bl-muted" role="status">Loading Barn Office…</p>} />}
        <Route path="*" element={flagsReady ? <Navigate to="/workspace/billing" replace /> : <p className="bl-muted" role="status">Loading Barn Office…</p>} />
      </Routes>
    </div>
  );
}
