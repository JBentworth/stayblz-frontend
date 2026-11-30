import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { canonicalPPPath } from "./components/pps/legacyRoutes";
import { isPPDestination } from "./components/pps/catalog";
import { useAuth } from "./auth";
import { CartProvider } from "./components/pps/CartContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
// Stayblz Chat is its own download, so the rest of the site stays light.
const Messages = lazy(() => import("./pages/Messages"));
const chatLoading = <p className="ws-loading" role="status" style={{ padding: 24 }}>Opening chat…</p>;
// Stayblz Paddock (video meetings) is its own download too.
const Paddock = lazy(() => import("./pages/Paddock"));
const GuestPaddock = lazy(() => import("./pages/Paddock").then((m) => ({ default: m.GuestPaddock })));
// Stayblz Data (Explore) is its own download too.
const StayblzData = lazy(() => import("./pages/StayblzData"));
const dataLoading = <p className="ws-loading" role="status" style={{ padding: 24 }}>Loading entries & results…</p>;
const paddockLoading = <p className="ws-loading" role="status" style={{ padding: 24 }}>Opening Stayblz Paddock…</p>;
// Stayblz Billing (plans, bills, the stable's Barn office, admin) is its own download too.
const Billing = lazy(() => import("./pages/Billing"));
const BillingInvoice = lazy(() => import("./pages/BillingInvoice"));
const PayLink = lazy(() => import("./pages/PayLink"));
const StableBilling = lazy(() => import("./pages/StableBilling"));
const BillingAdmin = lazy(() => import("./pages/admin/BillingAdmin"));
const billingLoading = <p className="ws-loading" role="status" style={{ padding: 24 }}>Opening Billing…</p>;
// Stayblz Stallions (directory, stallion pages, mating check, listing) is its own download.
const Stallions = lazy(() => import("./pages/Stallions"));
const stallionsLoading = <p className="ws-loading" role="status" style={{ padding: 24 }}>Opening Stayblz Stallions…</p>;
import Inventory from "./pages/Inventory";
import HorseTracker from "./pages/HorseTracker";
import MyRacing from "./pages/MyRacing";
import StableWorkspace from "./pages/StableWorkspace";
import StableVirtualStayblz from "./pages/StableVirtualStayblz";
import InvitationEntry from "./pages/InvitationEntry";
import AuthConfirm from "./pages/AuthConfirm";
import Profile from "./pages/Profile";
import PublishedRacing from "./pages/PublishedRacing";
import PastPerformances from "./pages/PastPerformances";
import StartupLoader from "./components/StartupLoader";
import FAQ from "./pages/FAQ";
import ServiceStatus from "./pages/ServiceStatus";
import Stables from "./pages/Stables";
import Administration from "./pages/Administration";
import Marketplace from "./pages/Marketplace";
import StayblzTV from "./pages/StayblzTV";
import { WorkspaceProvider, StableGate } from "./workspace";
import MfaChallenge from "./components/account/MfaChallenge";
import { canUse } from "./components/account/roles";
import StatusPage from "./components/status/StatusPage";
import Legal from "./pages/Legal";
import NotMe from "./pages/NotMe";
import Welcome from "./pages/Welcome";
import Updates from "./pages/Updates";
import UpdatePost from "./pages/UpdatePost";
import UpdatesAdmin from "./pages/admin/UpdatesAdmin";
import { UpdatesProvider } from "./components/updates/UpdatesContext";
import RaceDays from "./pages/racing/RaceDays";
import RaceDayPage from "./pages/racing/RaceDayPage";
import RacePage from "./pages/racing/RacePage";
import { HorsePage, PersonPage } from "./pages/racing/ProfilePages";
import { LeadersPage, StakesPage, WorkoutsPage } from "./pages/racing/ListPages";
import RacingAdmin from "./pages/admin/RacingAdmin";
import RaceDayEditor from "./pages/admin/RaceDayEditor";
import AccountSecurity from "./pages/account/AccountSecurity";
import AccountPreferences from "./pages/account/AccountPreferences";
import AccountNotifications from "./pages/account/AccountNotifications";
import { NotificationsProvider } from "./notifications/NotificationsContext";
// Stayblz Community: Feeds, member profiles, horse profiles, and the member's own horses.
import Feeds from "./pages/Feeds";
import MemberProfile from "./pages/MemberProfile";
import HorseProfile from "./pages/HorseProfile";
import CommunityPost from "./pages/CommunityPost";
import MyHorses from "./pages/MyHorses";
import { isAppPath } from "./appPaths";
import { signedInDestination } from "./authDestination";
import { Link } from "react-router-dom";

function PPLoginRedirect() {
  const { pathname: oldPathname, search } = useLocation();
  const pathname = canonicalPPPath(oldPathname);
  return (
    <Navigate
      to="/login"
      replace
      state={{
        destination: isPPDestination(pathname + search)
          ? pathname + search
          : "/pps",
        intent: "view past performances",
      }}
    />
  );
}

/** Old "Manage Updates" links keep working. */
function OldUpdatesAdminLink() {
  const { id = "" } = useParams();
  return <Navigate to={`/updates/manage/${id}`} replace />;
}

/** Signed in: skip the welcome page and go to the dashboard (or the page that asked for a log in). */
function SignedInHome() {
  const { state } = useLocation();
  return <Navigate to={signedInDestination(state)} replace />;
}

/** Signed out: known app pages go to log in; anything else is a real "not found". */
function SignedOutFallback() {
  const { pathname } = useLocation();
  return isAppPath(pathname) ? (
    <Navigate to="/login" replace />
  ) : (
    <StatusPage kind="not-found" standalone />
  );
}

export default function App() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  // The status page must open even while sign-in is still waiting for a server that doesn't answer.
  if (loading && pathname === "/status") return <ServiceStatus />;
  if (loading) {
    return <StartupLoader />;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Login />} />
        <Route path="/stables" element={<InvitationEntry kind="stable" />} />
        <Route
          path="/messages"
          element={<InvitationEntry kind="conversation" />}
        />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/status" element={<ServiceStatus />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/legal" element={<Legal kind="all" />} />
        <Route path="/updates" element={<Updates />} />
        <Route path="/updates/:slug" element={<UpdatePost />} />
        <Route path="/updates/manage/*" element={<Navigate to="/login" replace />} />
        <Route path="/bulletin" element={<Navigate to="/updates" replace />} />
        <Route path="/auth/confirm" element={<AuthConfirm />} />
        <Route path="/auth/not-me" element={<NotMe />} />
        {/* A stable's pay link: anyone with it can pay that one bill, no account needed. */}
        <Route
          path="/pay/:token"
          element={
            <Suspense fallback={billingLoading}>
              <PayLink standalone />
            </Suspense>
          }
        />
        <Route path="/pps/*" element={<PPLoginRedirect />} />
        {/* Stallion pages are public, so owners can share them; listing and requests ask to log in. */}
        <Route
          path="/stallions/*"
          element={
            <Suspense fallback={stallionsLoading}>
              <Stallions standalone />
            </Suspense>
          }
        />
        {/* Meeting links work for guests: they ask to join with a name. */}
        <Route
          path="/paddock/:code"
          element={
            <Suspense fallback={paddockLoading}>
              <GuestPaddock />
            </Suspense>
          }
        />
        <Route path="*" element={<SignedOutFallback />} />
      </Routes>
    );
  }

  // 2-step login is on and not yet passed: nothing else opens until the code is entered.
  if (user.mfaPending) return <MfaChallenge />;

  return (
    <Routes>
      {/* Already signed in: the home, log in and sign up addresses go straight into Stayblz. */}
      <Route path="/" element={<SignedInHome />} />
      <Route path="/login" element={<SignedInHome />} />
      <Route path="/signup" element={<SignedInHome />} />
      <Route path="/faq" element={<FAQ />} />
      <Route path="/status" element={<ServiceStatus />} />
      <Route path="/terms" element={<Legal kind="terms" />} />
      <Route path="/privacy" element={<Legal kind="privacy" />} />
      <Route path="/legal" element={<Legal kind="all" />} />
      <Route path="/auth/confirm" element={<AuthConfirm />} />
      <Route path="/auth/not-me" element={<NotMe />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route
        element={
          <WorkspaceProvider key={user.id}>
            <CartProvider key={user.id} accountId={user.id}>
              <UpdatesProvider>
                <NotificationsProvider>
                  <Layout />
                </NotificationsProvider>
              </UpdatesProvider>
            </CartProvider>
          </WorkspaceProvider>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/pps" element={<PastPerformances />} />
        <Route path="/pps/compare" element={<PastPerformances />} />
        <Route path="/pps/by-track" element={<PastPerformances />} />
        <Route path="/pps/day-passes" element={<PastPerformances />} />
        <Route path="/pps/store" element={<PastPerformances />} />
        <Route path="/pps/cart" element={<PastPerformances />} />
        <Route path="/pps/:productId" element={<PastPerformances />} />
        <Route path="/pps/:productId/:view" element={<PastPerformances />} />
        <Route path="/account" element={<Profile />} />
        <Route path="/account/security" element={<AccountSecurity />} />
        <Route path="/account/preferences" element={<AccountPreferences />} />
        <Route path="/account/notifications" element={<AccountNotifications />} />
        <Route path="/account/horses" element={<MyHorses />} />
        <Route path="/community" element={<Feeds />} />
        <Route path="/stayblz-data" element={<Suspense fallback={dataLoading}><StayblzData /></Suspense>} />
        <Route path="/community/people/:id" element={<MemberProfile />} />
        <Route path="/community/horses/:id" element={<HorseProfile />} />
        <Route path="/community/posts/:id" element={<CommunityPost />} />
        <Route path="/updates" element={<Updates />} />
        <Route path="/updates/:slug" element={<UpdatePost />} />
        {/* Admin tools for posts live inside Updates (one menu entry). The API checks the role again. */}
        <Route
          path="/updates/manage"
          element={canUse(user, "admin") ? <UpdatesAdmin /> : <StatusPage kind="not-found" />}
        />
        <Route
          path="/updates/manage/:id"
          element={canUse(user, "admin") ? <UpdatesAdmin /> : <StatusPage kind="not-found" />}
        />
        <Route path="/bulletin" element={<Navigate to="/updates" replace />} />
        <Route
          path="/racing-records/racecards"
          element={<PublishedRacing title="Racecards" kinds={["racecards"]} />}
        />
        <Route
          path="/racing-records/results"
          element={<PublishedRacing title="Results" kinds={["results"]} />}
        />
        <Route
          path="/racing-records/workouts"
          element={<PublishedRacing title="Workouts" kinds={["workouts"]} />}
        />
        <Route
          path="/racing-records/horses"
          element={<PublishedRacing title="Horses" kinds={["horses"]} />}
        />
        <Route
          path="/racing-records/jockeys"
          element={<PublishedRacing title="Jockeys" kinds={["jockeys"]} />}
        />
        <Route
          path="/racing-records/trainers"
          element={<PublishedRacing title="Trainers" kinds={["trainers"]} />}
        />
        <Route
          path="/racing-records/stakes"
          element={<PublishedRacing title="Stakes" kinds={["stakes"]} />}
        />
        <Route
          path="/racing-records/notes"
          element={<PublishedRacing title="Racing notes" kinds={["notes"]} />}
        />
        <Route
          path="/messages/:chatId?"
          element={
            <Suspense fallback={chatLoading}>
              <Messages />
            </Suspense>
          }
        />
        <Route
          path="/team-messages/:chatId?"
          element={
            <StableGate>
              <Suspense fallback={chatLoading}>
                <Messages mode="team" />
              </Suspense>
            </StableGate>
          }
        />
        <Route
          path="/paddock/:code?"
          element={
            <Suspense fallback={paddockLoading}>
              <Paddock />
            </Suspense>
          }
        />
        <Route path="/my-racing" element={<MyRacing />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/stallions/*" element={<Suspense fallback={stallionsLoading}><Stallions /></Suspense>} />
        <Route path="/tv" element={<StayblzTV />} />
        {/* Billing replaced the old "Subscription" page; its address still works. */}
        <Route path="/subscription" element={<Navigate to="/billing/plans" replace />} />
        <Route path="/billing/invoices/:id" element={<Suspense fallback={billingLoading}><BillingInvoice /></Suspense>} />
        <Route path="/billing/:section?" element={<Suspense fallback={billingLoading}><Billing /></Suspense>} />
        <Route path="/pay/:token" element={<Suspense fallback={billingLoading}><PayLink /></Suspense>} />
        <Route
          path="/workspace/billing/*"
          element={
            <StableGate>
              <Suspense fallback={billingLoading}>
                <StableBilling />
              </Suspense>
            </StableGate>
          }
        />
        <Route path="/workspace" element={<StableWorkspace />} />
        <Route
          path="/workspace/virtual"
          element={
            <StableGate>
              <StableVirtualStayblz />
            </StableGate>
          }
        />
        <Route
          path="/inventory"
          element={
            <StableGate>
              <Inventory />
            </StableGate>
          }
        />
        <Route
          path="/tracker"
          element={
            <StableGate>
              <HorseTracker />
            </StableGate>
          }
        />
        <Route path="/entries" element={<RaceDays mode="entries" />} />
        <Route path="/results" element={<RaceDays mode="results" />} />
        <Route path="/workouts" element={<WorkoutsPage />} />
        <Route path="/stakes" element={<StakesPage />} />
        <Route path="/statistics" element={<LeadersPage />} />
        <Route
          path="/speed-figures"
          element={
            <StatusPage
              kind="unavailable"
              title="Speed figures aren't available yet"
              message="Stayblz doesn't publish its own speed figures yet. Official results, charts and leaders are available now."
              actions={
                <Link className="btn btn-primary status-primary" to="/results">
                  See results
                </Link>
              }
            />
          }
        />
        <Route path="/racing/days/:id" element={<RaceDayPage />} />
        <Route path="/racing/races/:id" element={<RacePage />} />
        <Route path="/racing/horses/:id" element={<HorsePage />} />
        <Route path="/racing/people/:id" element={<PersonPage />} />
        <Route
          path="/virtual-stable"
          element={<Navigate to="/my-racing" replace />}
        />
        <Route path="/stables" element={<Stables />} />
        {canUse(user, "admin") && (
          <>
            <Route path="/admin/updates" element={<Navigate to="/updates/manage" replace />} />
            <Route path="/admin/updates/:id" element={<OldUpdatesAdminLink />} />
            <Route path="/admin/racing" element={<RacingAdmin />} />
            <Route path="/admin/racing/days/:id" element={<RaceDayEditor />} />
            <Route path="/admin/billing/:section?" element={<Suspense fallback={billingLoading}><BillingAdmin /></Suspense>} />
          </>
        )}
        <Route
          path="/administration"
          element={
            canUse(user, "admin") ? (
              <Administration />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />
        <Route
          path="/betting"
          element={
            <StatusPage
              kind="unavailable"
              title="Wagering isn't available"
              message="Wagering, deposits and payments are not connected. No real-money bets can be placed on Stayblz."
              actions={
                <Link className="btn btn-primary status-primary" to="/entries">
                  Explore racecards
                </Link>
              }
            />
          }
        />
        <Route path="*" element={<StatusPage kind="not-found" />} />
      </Route>
    </Routes>
  );
}