import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import SectionNav from "../components/SectionNav";
import TestModeNotice from "../components/billing/TestModeNotice";
import YourPlans from "../components/billing/YourPlans";
import PlansList from "../components/billing/PlansList";
import PaymentMethods from "../components/billing/PaymentMethods";
import BillingHistory from "../components/billing/BillingHistory";
import { billingApi, type CatalogItem, type Invoice, type Overview, type Subscription } from "../components/billing/billingApi";
import LoadNotice from "../components/load/LoadNotice";
import { runTimed } from "../components/load/useTimedLoad";
import "../components/billing/billing.css";
import OwnerAnna from "../components/billing/OwnerAnna";
import ConsentHistory, { loadBillingConsents } from "../components/billing/ConsentHistory";
import { useFeatures } from "../features/flags";
import { prefetchRouteData } from "../routeDataPrefetch";
import StayblzAiPlan from "../ai/StayblzAiPlan";
import PlanPicker from "../components/billing/PlanPicker";
import { restoreApplePurchases, usesApplePurchases } from "../lib/appleIap";

const CheckoutDialog = lazy(() => import("../components/billing/CheckoutDialog"));
const PayDialog = lazy(() => import("../components/billing/PayDialog"));

const SECTIONS = [
  { to: "/billing", label: "Overview" },
  { to: "/billing/plans", label: "Plans" },
  { to: "/billing/methods", label: "Payment methods" },
  { to: "/billing/history", label: "Invoices & receipts" },
];

/** Billing: your plans, bills from stables, cards and bank accounts, receipts. */
export default function Billing() {
  const { section = "" } = useParams();
  const [search] = useSearchParams();
  const returnTo = search.get("returnTo") ?? "";
  const back = returnTo.startsWith("/") && !returnTo.startsWith("//") && !returnTo.includes("://") ? returnTo.slice(0, 200) : "";
  const { user } = useAuth();
  const flags = useFeatures();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkout, setCheckout] = useState<CatalogItem | null>(null);
  const [pay, setPay] = useState<{ invoice: Invoice; sub?: Subscription } | null>(null);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const next = await runTimed((signal) => billingApi.overview(signal));
      if (mine !== generation.current) return;
      setData(next);
      setError("");
    } catch (e) {
      // Keep what's on screen after a failed refresh; only an empty page shows the error.
      if (mine === generation.current) setError(e instanceof Error ? e.message : "Billing couldn't be loaded.");
    }
  }, []);
  useEffect(() => {
    prefetchRouteData("/billing");
    void import("../components/billing/CheckoutDialog");
    void import("../components/billing/PayDialog");
    void Promise.all([load(), loadBillingConsents().catch(() => undefined)]);
    return () => {
      generation.current++;
    };
  }, [load]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  if (section && !["plans", "methods", "history"].includes(section)) return <Navigate to="/billing" replace />;

  return (
    <div className="bl-page">
      <header className="bl-head">
        <div>
          <span className="bl-kicker">ACCOUNT</span>
          <h1>My bills & plans</h1>
          <p>Your Stayblz plans, bills from a barn, cards and receipts. Barn invoices you send live in <Link to="/workspace/billing">Barn office</Link>.</p>
        </div>
        {canUse(user, "admin") && (
          <div className="bl-head-actions">
            <Link className="btn btn-quiet" to="/admin/billing">
              Billing admin
            </Link>
          </div>
        )}
      </header>
      <SectionNav label="Billing sections" links={SECTIONS} />
      <TestModeNotice />
      {usesApplePurchases() && (
        <p>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              void restoreApplePurchases()
                .then(() => setNotice("Purchases restored."))
                .catch((reason) => setError(reason instanceof Error ? reason.message : "Purchases could not be restored."));
            }}
          >
            Restore purchases
          </button>
        </p>
      )}
      {flags.barnAssistant ? <OwnerAnna /> : null}
      {section === "" || section === "plans" ? <StayblzAiPlan /> : null}
      {notice && (
        <p className="bl-ok" role="status">
          {notice}
        </p>
      )}
      {section === "history" ? (
        <BillingHistory />
      ) : (
        <>
          {!data ? (
            <LoadNotice loading={!error} error={error} hasData={false} loadingText="Loading billing…" onRetry={() => void load()} />
          ) : (
            <>
              {error && (
                <p className="bl-error" role="alert">
                  {error}{" "}
                  <button type="button" className="bl-link" onClick={() => void load()}>
                    Try again
                  </button>
                </p>
              )}
              {section === "" && (
                <YourPlans
                  data={data}
                  onChanged={load}
                  notify={setNotice}
                  onSubscribe={setCheckout}
                  onPayPlan={(s) => s.openInvoice && setPay({ invoice: s.openInvoice, sub: s })}
                  onPayBill={(invoice) => setPay({ invoice })}
                />
              )}
              {section === "plans" && (flags.billingPlans ? <PlanPicker /> : <PlansList data={data} onSubscribe={setCheckout} />)}
              {section === "methods" && (
                <>
                  {back && <p><Link to={back}>Back to your sale</Link></p>}
                  <PaymentMethods data={data} onChanged={load} notify={setNotice} />
                </>
              )}
            </>
          )}
          {(section === "" || section === "methods") && <ConsentHistory />}
        </>
      )}
      {checkout && (
        <Suspense fallback={null}>
          <CheckoutDialog item={checkout} onClose={() => setCheckout(null)} onDone={load} />
        </Suspense>
      )}
      {pay && (
        <Suspense fallback={null}>
          <PayDialog
            invoice={pay.invoice}
            subscriptionId={pay.sub?.id}
            onClose={() => setPay(null)}
            onPaid={(message) => {
              setPay(null);
              setNotice(message);
              void load();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
