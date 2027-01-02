import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useParams, Link } from "react-router-dom";
import { canonicalPPPath } from "./components/pps/legacyRoutes";
import { isPPDestination } from "./components/pps/catalog";
import { useAuth } from "./auth";
const loadLayout = () => loadPageModule(() => import("./components/Layout"));
const Layout = lazy(loadLayout);
import Login from "./pages/Login";
import PasskeySetupCard from "./components/auth/PasskeySetupCard";
import { loadPasskeySetupOffer } from "./components/auth/passkeyOffer";
import StartupLoader from "./components/StartupLoader";
import SessionReconnect from "./components/SessionReconnect";
import PageLoading from "./components/ui/PageLoading";
import { WorkspaceProvider, StableGate } from "./workspace";
import PaidFeatureHost from "./components/billing/PaidFeature";
import MfaChallenge from "./components/account/MfaChallenge";
import { canUse } from "./components/account/roles";
import StatusPage from "./components/status/StatusPage";
import { UpdatesProvider } from "./components/updates/UpdatesContext";
import { NotificationsProvider } from "./notifications/NotificationsContext";
import { HorseAlertLink, HorsesAlertLink, MemberAlertLink, MembersAlertLink, StayblzTvLiveLink } from "./alerts/AlertDeepLinks";
import { isAppPath } from "./appPaths";
import { MailOn, NominationsOn, NominationsSignedOut, PayOn } from "./nominations/Gate";
import { allowedDestination, clearAuthReturn, signedInDestination, storedAuthReturn } from "./authDestination";
import { loadPageModule, noteNavigationIntent, page, preloadPages } from "./lazyPages";
import { preloadForPath } from "./routePreload";
import { sessionHint } from "./sessionHint";
import { formfavHorseRedirectTo } from "./share/horseLinks";
import { bindRoutePrefetch, prefetchNavChunks, prefetchPath, registerRoutePrefetch } from "./routePrefetch";
import { prefetchRouteData } from "./routeDataPrefetch";
import { holdRouteReady, markRouteReady, whenRouteReady } from "./routeReady";

// Only the frame of the app (the layout, the log in card, error pages) is in the first download. Every page
// below is its own small file: the one being opened is fetched first, the rest quietly a moment later
// (lazyPages.ts), so moving between pages doesn't wait either.
const Dashboard = page(() => import("./pages/Dashboard"));
const Messages = page(() => import("./pages/Messages"));
const Feeds = page(() => import("./pages/Feeds"));
const Updates = page(() => import("./pages/Updates"));
const UpdatePost = page(() => import("./pages/UpdatePost"));
const MyRacing = page(() => import("./pages/MyRacing"));
const Profile = page(() => import("./pages/Profile"));
const MyHorses = page(() => import("./pages/MyHorses"));
const Marketplace = page(() => import("./pages/Marketplace"));
const PublicMarketplaceListing = page(() => import("./pages/PublicMarketplaceListing"));
const MarketplaceShareRedirect = page(() =>
  import("./pages/PublicMarketplaceListing").then((m) => ({ default: m.MarketplaceShareRedirect })),
);
const StableWorkspace = page(() => import("./pages/StableWorkspace"));
const Stables = page(() => import("./pages/Stables"));
const Inventory = page(() => import("./pages/Inventory"));
const InventoryHorse = page(() => import("./pages/InventoryHorse"));
const HorseTracker = page(() => import("./pages/HorseTracker"));
const StableVirtualStayblz = page(() => import("./pages/StableVirtualStayblz"));
const RaceDays = page(() => import("./pages/racing/RaceDays"));
const RaceDayPage = page(() => import("./pages/racing/RaceDayPage"));
const RacePage = page(() => import("./pages/racing/RacePage"));
const HorsePage = page(() => import("./pages/racing/ProfilePages").then((m) => ({ default: m.HorsePage })));
const PersonPage = page(() => import("./pages/racing/ProfilePages").then((m) => ({ default: m.PersonPage })));
const LeadersPage = page(() => import("./pages/racing/ListPages").then((m) => ({ default: m.LeadersPage })));
const StakesPage = page(() => import("./pages/racing/ListPages").then((m) => ({ default: m.StakesPage })));
const WorkoutsPage = page(() => import("./pages/racing/ListPages").then((m) => ({ default: m.WorkoutsPage })));
const StayblzData = page(() => import("./pages/StayblzData"));
const MemberProfile = page(() => import("./pages/MemberProfile"));
const HorseProfile = page(() => import("./pages/HorseProfile"));
const CommunityPost = page(() => import("./pages/CommunityPost"));
const PublicPost = page(() => import("./pages/PublicPost"));
const PublicHorse = page(() => import("./pages/PublicHorse"));
const AccountSecurity = page(() => import("./pages/account/AccountSecurity"));
const AccountDelete = page(() => import("./pages/account/AccountDelete"));
const AccountPreferences = page(() => import("./pages/account/AccountPreferences"));
const AccountNotifications = page(() => import("./pages/account/AccountNotifications"));
const AlertSettingsPage = page(() => import("./alerts/AlertSettingsPage"));
const Paddock = page(() => import("./pages/Paddock"));
const GuestPaddock = page(() => import("./pages/Paddock").then((m) => ({ default: m.GuestPaddock })));
const Stallions = page(() => import("./pages/Stallions"));
const StayblzTV = page(() => import("./pages/StayblzTV"));
const WorkoutHorsePage = page(() => import("./pages/WorkoutHorse"));
const Billing = page(() => import("./pages/Billing"));
const BillingInvoice = page(() => import("./pages/BillingInvoice"));
const PayLink = page(() => import("./pages/PayLink"));
const StableBilling = page(() => import("./pages/StableBilling"));
const BarnWatch = page(() => import("./pages/BarnWatch"));
const BarnWatchInvite = page(() => import("./pages/BarnWatchInvite"));
const BarnWatchTv = page(() => import("./pages/BarnWatchTv"));
const BarnWatchMemberInvite = page(() => import("./pages/BarnWatchMemberInvite"));

function BarnWatchLiveRedirect() {
  const { barnId = "" } = useParams();
  const location = useLocation();
  const camera = new URLSearchParams(location.search).get("camera") ?? "";
  const query = barnId ? `?barn=${encodeURIComponent(barnId)}` : "";
  const to = camera ? `/workspace/barn-watch/${encodeURIComponent(camera)}${query}` : `/workspace/barn-watch${query}`;
  return <Navigate to={to} replace />;
}
const Reproduction = page(() => import("./pages/Reproduction"));
const ReproShare = page(() => import("./pages/ReproShare"));
const PastPerformances = page(() => import("./pages/PastPerformances"));
const PublishedRacing = page(() => import("./pages/PublishedRacing"));
const FAQ = page(() => import("./pages/FAQ"));
const ServiceStatus = page(() => import("./pages/ServiceStatus"));
const Legal = page(() => import("./pages/Legal"));
const Compliance = page(() => import("./pages/Compliance"));
const InvitationEntry = page(() => import("./pages/InvitationEntry"));
const AuthConfirm = page(() => import("./pages/AuthConfirm"));
const NotMe = page(() => import("./pages/NotMe"));
const Welcome = page(() => import("./pages/Welcome"));
const Join = page(() => import("./pages/Join"));
const JoinSignedIn = page(() => import("./pages/Join").then((m) => ({ default: m.JoinSignedIn })));
const WatchGroupsPage = page(() => import("./watch-groups/WatchGroupsPage"));
const WatchGroupPage = page(() => import("./watch-groups/WatchGroupPage"));
const WatchGroupJoin = page(() => import("./watch-groups/WatchGroupJoin"));
function JoinStartSignedOut() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/join", search }} replace />;
}
const JoinStart = page(() => import("./pages/JoinStart"));
const Administration = page(() => import("./pages/Administration"));
const TeamTasks = page(() => import("./pages/TeamTasks"));
const UpdatesAdmin = page(() => import("./pages/admin/UpdatesAdmin"));
const RacingAdmin = page(() => import("./pages/admin/RacingAdmin"));
const RaceDayEditor = page(() => import("./pages/admin/RaceDayEditor"));
const BillingAdmin = page(() => import("./pages/admin/BillingAdmin"));
const CarePage = page(() => import("./care/CarePage"));
const InvitesPage = page(() => import("./care/InvitesPage"));
const InvitePage = page(() => import("./care/InvitePage"));
const ClientInvitePage = page(() => import("./pages/ClientInvite"));
const HandoffClaimPage = page(() => import("./pages/HandoffClaim"));
const HorsesInMyCarePage = page(() => import("./pages/HorsesInMyCare"));
const Auctions = page(() => import("./pages/Auctions"));
const CatalogPage = page(() => import("./components/auction/CatalogPage"));
const SaleCatalogRoute = page(() => import("./components/auction/SaleCatalogPage"));
const CatalogLookupRoute = page(() => import("./components/auction/CatalogLookupPage"));
const StayblzCatalogRoute = page(() => import("./components/auction/StayblzCatalogView"));
const GeneratedCatalogRoute = page(() => import("./components/auction/GeneratedCatalogRoute"));
const AuctionAdmin = page(() => import("./pages/admin/AuctionAdmin"));
const HipAiPaywallAdmin = page(() => import("./pages/admin/HipAiPaywallAdmin"));
const AiUsageAdmin = page(() => import("./pages/admin/AiUsageAdmin"));
const JamesonAdmin = page(() => import("./pages/admin/JamesonAdmin"));
const ReportsAdmin = page(() => import("./pages/admin/ReportsAdmin"));
const AccountPayment = page(() => import("./pages/account/AccountPayment"));
const MySchedule = page(() => import("./nominations/MySchedule"));
const NominationsCalendar = page(() => import("./nominations/CalendarPage"));
const NominationRace = page(() => import("./nominations/RaceSheet"));
const NominationPay = page(() => import("./nominations/pay/PayFlow"));
const NominationMailStatus = page(() => import("./nominations/mail/MailStatus"));
const NominationFormEditor = page(() => import("./nominations/pay/FormEditor"));
const NominationsAdmin = page(() => import("./nominations/admin/NominationsAdmin"));
const NominationTrack = page(() => import("./nominations/TrackPage"));
const ClaimGame = page(() => import("./claim-game/ClaimGamePage"));
const StayblzAi = page(() => import("./ai/AiPage"));
const SupremeQChallenge = page(() => import("./challenge/LeaderboardPage"));
const SupremeQNominate = page(() => import("./challenge/NominationPage"));
const SupremeQPayouts = page(() => import("./challenge/PayoutLedgerPage"));

function preloadActiveRoute(pathname: string) {
  void loadLayout();
  preloadForPath(pathname);
  prefetchRouteData(pathname);
  if (pathname.startsWith("/stayblz-data")) StayblzData.preload();
  else if (pathname.startsWith("/claim-game")) ClaimGame.preload();
  else if (pathname === "/" || pathname.startsWith("/dashboard") || pathname === "/login" || pathname === "/signup") Dashboard.preload();
  else if (pathname.startsWith("/challenge")) SupremeQChallenge.preload();
  else if (pathname.startsWith("/my-racing")) MyRacing.preload();
  else if (pathname.startsWith("/tasks")) TeamTasks.preload();
  else if (pathname.startsWith("/auction/catalog") || pathname === "/sale-catalogs") StayblzCatalogRoute.preload();
  else prefetchPath(pathname);
}

registerRoutePrefetch((path) => path === "/stayblz-data" || path.startsWith("/stayblz-data/"), () => StayblzData.preload());
registerRoutePrefetch((path) => path === "/community" || path.startsWith("/community/"), () => Feeds.preload());
registerRoutePrefetch((path) => path.startsWith("/messages") || path.startsWith("/team-messages"), () => Messages.preload());
registerRoutePrefetch((path) => path.startsWith("/stallions"), () => Stallions.preload());
registerRoutePrefetch((path) => path.startsWith("/auctions"), () => Auctions.preload());
registerRoutePrefetch((path) => path === "/tv" || (path.startsWith("/tv/") && path !== "/tv/barn-watch" && !path.startsWith("/tv/barn-watch/")), () => StayblzTV.preload());
registerRoutePrefetch((path) => path === "/tv/barn-watch", () => BarnWatchTv.preload());
registerRoutePrefetch((path) => path.startsWith("/paddock"), () => Paddock.preload());
registerRoutePrefetch((path) => path === "/billing" || path.startsWith("/billing/"), () => {
  Billing.preload();
});
registerRoutePrefetch((path) => path === "/marketplace" || path.startsWith("/marketplace/"), () => {
  Marketplace.preload();
});
registerRoutePrefetch((path) => path.startsWith("/auction/catalog") || path === "/sale-catalogs", () => {
  StayblzCatalogRoute.preload();
});
registerRoutePrefetch((path) => path === "/account/horses" || path.startsWith("/account/horses/") || path === "/my-horses", () => {
  MyHorses.preload();
});
registerRoutePrefetch((path) => path === "/nominations" || path.startsWith("/nominations/"), () => {
  MySchedule.preload();
});
registerRoutePrefetch((path) => path === "/challenge" || path.startsWith("/challenge/"), () => SupremeQChallenge.preload());
registerRoutePrefetch((path) => path.startsWith("/my-racing"), () => MyRacing.preload());
registerRoutePrefetch((path) => path.startsWith("/tasks"), () => TeamTasks.preload());
bindRoutePrefetch();

const firstPath = typeof window === "undefined" ? "" : window.location.pathname;
// Public stallion, marketplace, and catalog pages start their own files and reads immediately,
// even while /api/auth/session is still in flight.
if (
  firstPath.startsWith("/stallions") ||
  firstPath === "/marketplace" ||
  firstPath.startsWith("/auction/catalog") ||
  firstPath === "/sale-catalogs"
) {
  if (firstPath.startsWith("/stallions")) Stallions.preload();
  if (firstPath === "/marketplace") Marketplace.preload();
  if (firstPath.startsWith("/auction/catalog") || firstPath === "/sale-catalogs") StayblzCatalogRoute.preload();
  prefetchRouteData(firstPath + (typeof window === "undefined" ? "" : window.location.search));
  noteNavigationIntent(2500);
}
// Signed in the last time this device knew: the frame and the page being opened download together.
if (sessionHint() === "in") preloadActiveRoute(firstPath);
// A hard reload of /claim-game or /stayblz-data starts the page file and reads even before the session hint is read.
if (firstPath.startsWith("/claim-game")) {
  void loadLayout();
  ClaimGame.preload();
  prefetchRouteData(firstPath + (typeof window === "undefined" ? "" : window.location.search));
}
if (firstPath.startsWith("/stayblz-data")) {
  void loadLayout();
  StayblzData.preload();
  prefetchRouteData(firstPath + (typeof window === "undefined" ? "" : window.location.search));
}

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
  const { state, search } = useLocation();
  const [destination] = useState(() => {
    const fromState = signedInDestination(state);
    if (fromState !== "/dashboard") return fromState;
    const query = new URLSearchParams(search).get("returnTo") ?? "";
    if (allowedDestination(query)) return query;
    return storedAuthReturn() || "/dashboard";
  });
  const [setup, setSetup] = useState<"check" | "offer" | "go">("check");
  useEffect(() => {
    clearAuthReturn();
  }, []);
  useEffect(() => {
    let live = true;
    loadPasskeySetupOffer().then((offer) => {
      if (live) setSetup(offer ? "offer" : "go");
    });
    return () => {
      live = false;
    };
  }, []);
  if (setup === "check") return <PageLoading standalone />;
  if (setup === "offer") return <PasskeySetupCard onDone={() => setSetup("go")} />;
  return <Navigate to={destination} replace />;
}

/** Log in, then open the page that was asked for (a shared horse, a bill, TV, and so on). */
function AskToLogIn() {
  const { pathname, search } = useLocation();
  return <Navigate to="/login" replace state={{ destination: `${pathname}${search}` }} />;
}

/** Signed out: known app pages go to log in; anything else is a real "not found". */
function SignedOutFallback() {
  const { pathname } = useLocation();
  return isAppPath(pathname) ? <AskToLogIn /> : <StatusPage kind="not-found" standalone />;
}

/** Old /formfav/horse notification links open the public /h/ff_… page. */
function FormFavHorseRedirect() {
  const { user } = useAuth();
  const { search } = useLocation();
  return <Navigate to={formfavHorseRedirectTo(search, !!user)} replace />;
}

export default function App() {
  const { user, loading, restoring, restoreError, preferLogin, retryRestore, chooseDifferentAccount } = useAuth();
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (pathname.startsWith("/claim-game")) holdRouteReady();
    else markRouteReady();
  }, [pathname]);

  // Once the first screen is up, fetch the other pages quietly so moving around doesn't wait.
  useEffect(() => {
    if (!loading && user) {
      preloadActiveRoute(pathname);
      const warmShell = () => {
        prefetchNavChunks();
        preloadPages();
      };
      if (pathname.startsWith("/claim-game")) {
        const stop = whenRouteReady(warmShell, 20_000);
        return stop;
      }
      warmShell();
    }
  }, [loading, user, pathname]);

  useEffect(() => {
    if (pathname.startsWith("/h/")) PublicHorse.preload();
    if (pathname.startsWith("/stallions") || pathname === "/marketplace" || pathname.startsWith("/auction/catalog")) {
      prefetchRouteData(pathname + window.location.search);
      if (pathname.startsWith("/stallions")) Stallions.preload();
      if (pathname === "/marketplace") Marketplace.preload();
      if (pathname.startsWith("/auction/catalog")) StayblzCatalogRoute.preload();
    }
  }, [pathname]);

  // Barn Watch TV is a public kiosk. It must open without a Stayblz login, including while the session check is in flight.
  if (pathname === "/tv/barn-watch") {
    return (
      <Suspense fallback={<PageLoading standalone />}>
        <BarnWatchTv />
      </Suspense>
    );
  }

  // The status page must open even while sign-in is still waiting for a server that doesn't answer.
  if (loading && pathname === "/status")
    return (
      <Suspense fallback={<StartupLoader />}>
        <ServiceStatus />
      </Suspense>
    );
  // Shared horse, stallion, marketplace, and catalog pages are public. A first visit, or a
  // slow session check, should not hide them behind "Opening Stayblz…". /api/auth/session
  // still revalidates in the background.
  const publicFirstPaint =
    pathname.startsWith("/h/") ||
    pathname.startsWith("/stallions") ||
    pathname === "/marketplace" ||
    pathname.startsWith("/auction/catalog") ||
    pathname === "/sale-catalogs" ||
    pathname === "/tv/barn-watch";
  // Claim Game is signed-in, but a cached session snapshot can open the board
  // while /api/auth/session is still in flight. Direct /claim-game loads must
  // not sit on "Opening Stayblz…" for a slow session check.
  const claimGameFirstPaint = pathname.startsWith("/claim-game") && Boolean(user);
  if (loading && !publicFirstPaint && !claimGameFirstPaint) {
    return <StartupLoader />;
  }

  // A previously signed-in device whose session check failed for a restart, timeout, or network
  // error keeps the reconnect screen. A real 401 still opens log in. Public pages stay reachable.
  const reconnectInsteadOfLogin =
    !user &&
    !preferLogin &&
    Boolean(restoreError) &&
    sessionHint() === "in" &&
    pathname !== "/status" &&
    !publicFirstPaint;
  if (reconnectInsteadOfLogin) {
    return (
      <SessionReconnect
        retrying={restoring}
        onRetry={retryRestore}
        onDifferentAccount={chooseDifferentAccount}
      />
    );
  }

  // Login and sign-up stay on the signed-out routes until the session check finishes, so a stale
  // cached snapshot cannot bounce /signup to the dashboard and then to log in.
  if (!user || (restoring && (pathname === "/login" || pathname === "/signup"))) {
    return (
      <Suspense fallback={<PageLoading standalone />}>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Login />} />
        <Route path="/join" element={<Join />} />
        <Route path="/join/start" element={<JoinStartSignedOut />} />
        <Route path="/stables" element={<InvitationEntry kind="stable" />} />
        <Route
          path="/messages"
          element={<InvitationEntry kind="conversation" />}
        />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/status" element={<ServiceStatus />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/terms-of-service" element={<Navigate to="/terms" replace />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/legal" element={<Legal kind="all" />} />
        <Route path="/delete-account" element={<Compliance kind="delete-account" />} />
        <Route path="/account-deletion" element={<Navigate to="/delete-account" replace />} />
        <Route path="/support" element={<Compliance kind="support" />} />
        <Route path="/updates" element={<Updates />} />
        <Route path="/updates/:slug" element={<UpdatePost />} />
        <Route path="/updates/manage/*" element={<AskToLogIn />} />
        <Route path="/notifications" element={<AskToLogIn />} />
        <Route path="/bulletin" element={<Navigate to="/updates" replace />} />
        <Route path="/auth/confirm" element={<AuthConfirm />} />
        <Route path="/auth/not-me" element={<NotMe />} />
        {/* A stable's pay link: anyone with it can pay that one bill, no account needed. */}
        <Route
          path="/pay/:token"
          element={
            <PayLink standalone />
          }
        />
        <Route path="/pps/*" element={<PPLoginRedirect />} />
        {/* Stallion pages are public, so owners can share them; listing and requests ask to log in. */}
        <Route
          path="/stallions/*"
          element={
            <Stallions standalone />
          }
        />
        {/* Meeting links work for guests: they ask to join with a name. */}
        <Route
          path="/paddock/:code"
          element={
            <GuestPaddock />
          }
        />
        {/* A feed post shared outside Stayblz. Logged-out visitors can read it. */}
        <Route path="/p/:id" element={<PublicPost />} />
        <Route path="/h/:id" element={<PublicHorse />} />
        <Route path="/formfav/horse" element={<FormFavHorseRedirect />} />
        {/* Marketplace browse is public. Signed-out visitors can read for-sale listings. */}
        <Route path="/marketplace" element={<Marketplace standalone />} />
        {/* A Marketplace listing shared outside Stayblz. Signed-out visitors can read it. */}
        <Route path="/marketplace/:id" element={<PublicMarketplaceListing />} />
        <Route path="/share/marketplace/:id" element={<MarketplaceShareRedirect />} />
        <Route path="/my-horses" element={<Navigate to="/account/horses" replace />} />
        <Route path="/sale-catalogs" element={<Navigate to="/auction/catalog/built" replace />} />
        <Route path="/care/invite/:token" element={<InvitePage />} />
        <Route path="/invite/client/:token" element={<ClientInvitePage />} />
        <Route path="/handoff/:token" element={<HandoffClaimPage />} />
        <Route path="/watch-groups/join/:token" element={<WatchGroupJoin />} />
        <Route path="/barn-watch/invite/member/:inviteId" element={<BarnWatchMemberInvite />} />
        <Route path="/barn-watch/invite/:token" element={<BarnWatchInvite />} />
        <Route path="/repro/share/:token" element={<ReproShare />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/auction/catalog/built" element={<StayblzCatalogRoute />} />
        <Route path="/auction/catalog/horse/:horseId" element={<GeneratedCatalogRoute />} />
        <Route path="/nominations/*" element={<NominationsSignedOut />} />
        <Route path="/admin/nominations" element={<NominationsSignedOut />} />
        <Route path="*" element={<SignedOutFallback />} />
      </Routes>
      </Suspense>
    );
  }

  // 2-step login is on and not yet passed: nothing else opens until the code is entered.
  if (user.mfaPending) return <MfaChallenge />;

  return (
    <WorkspaceProvider key={user.id}>
    <PaidFeatureHost />
    <UpdatesProvider>
    <NotificationsProvider>
    <Suspense fallback={<PageLoading standalone />}>
    <Routes>
      {/* Already signed in: the home, log in and sign up addresses go straight into Stayblz. */}
      <Route path="/" element={<SignedInHome />} />
      <Route path="/login" element={<SignedInHome />} />
      <Route path="/signup" element={<SignedInHome />} />
      <Route path="/join" element={<JoinSignedIn />} />
      <Route path="/join/start" element={<JoinStart />} />
      <Route path="/faq" element={<FAQ />} />
      <Route path="/repro/share/:token" element={<ReproShare />} />
      <Route path="/barn-watch/invite/member/:inviteId" element={<BarnWatchMemberInvite />} />
      <Route path="/barn-watch/invite/:token" element={<BarnWatchInvite />} />
      <Route path="/status" element={<ServiceStatus />} />
      <Route path="/terms" element={<Legal kind="terms" />} />
      <Route path="/terms-of-service" element={<Navigate to="/terms" replace />} />
      <Route path="/privacy" element={<Legal kind="privacy" />} />
      <Route path="/legal" element={<Legal kind="all" />} />
      <Route path="/delete-account" element={<Compliance kind="delete-account" />} />
      <Route path="/account-deletion" element={<Navigate to="/delete-account" replace />} />
      <Route path="/support" element={<Compliance kind="support" />} />
      <Route path="/auth/confirm" element={<AuthConfirm />} />
      <Route path="/auth/not-me" element={<NotMe />} />
      <Route path="/formfav/horse" element={<FormFavHorseRedirect />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route element={<Layout />}>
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
        <Route path="/account/delete" element={<AccountDelete />} />
        <Route path="/account/preferences" element={<AccountPreferences />} />
        <Route path="/account/payment" element={<AccountPayment />} />
        <Route path="/account/notifications" element={<AccountNotifications />} />
        <Route path="/settings/notifications" element={<AlertSettingsPage />} />
        <Route path="/notifications" element={<Navigate to="/account/notifications" replace />} />
        <Route path="/account/registry-memberships" element={<Navigate to="/account/preferences" replace />} />
        <Route path="/horses" element={<HorsesAlertLink />} />
        <Route path="/horses/:id" element={<HorseAlertLink />} />
        <Route path="/members" element={<MembersAlertLink />} />
        <Route path="/members/:id" element={<MemberAlertLink />} />
        <Route path="/stayblz-tv/live/:videoId" element={<StayblzTvLiveLink />} />
        <Route path="/account/horses" element={<MyHorses />} />
        <Route path="/my-horses" element={<Navigate to="/account/horses" replace />} />
        <Route path="/nominations" element={<NominationsOn><MySchedule /></NominationsOn>} />
        <Route path="/nominations/tracks/:slug" element={<NominationsOn><NominationTrack /></NominationsOn>} />
        <Route path="/nominations/calendar" element={<NominationsOn><NominationsCalendar /></NominationsOn>} />
        <Route path="/nominations/races/:raceId/pay" element={<PayOn><NominationPay /></PayOn>} />
        <Route path="/nominations/mail/:mailingId" element={<MailOn><NominationMailStatus /></MailOn>} />
        <Route path="/nominations/races/:raceId" element={<NominationsOn><NominationRace /></NominationsOn>} />
        <Route path="/account/horses/:horseId/care" element={<CarePage />} />
        <Route path="/care/invites" element={<InvitesPage />} />
        <Route path="/horses-in-my-care" element={<HorsesInMyCarePage />} />
        <Route path="/care/invite/:token" element={<InvitePage />} />
        <Route path="/invite/client/:token" element={<ClientInvitePage />} />
        <Route path="/handoff/:token" element={<HandoffClaimPage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/community" element={<Feeds />} />
        <Route path="/stayblz-data" element={<StayblzData />} />
        <Route path="/community/people/:id" element={<MemberProfile />} />
        <Route path="/community/horses/:id" element={<HorseProfile />} />
        <Route path="/community/posts/:id" element={<CommunityPost />} />
        <Route path="/p/:id" element={<PublicPost />} />
        <Route path="/h/:id" element={<PublicHorse />} />
        <Route path="/marketplace/:id" element={<PublicMarketplaceListing />} />
        <Route path="/share/marketplace/:id" element={<MarketplaceShareRedirect />} />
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
            <Messages />
          }
        />
        <Route
          path="/team-messages/:chatId?"
          element={
            <StableGate>
              <Messages mode="team" />
            </StableGate>
          }
        />
        <Route
          path="/paddock/:code?"
          element={
            <Paddock />
          }
        />
        <Route path="/my-racing" element={<MyRacing />} />
        <Route path="/watch-groups" element={<WatchGroupsPage />} />
        <Route path="/watch-groups/join/:token" element={<WatchGroupJoin />} />
        <Route path="/watch-groups/:id" element={<WatchGroupPage />} />
        <Route path="/following" element={<Navigate to="/my-racing?tab=virtual" replace />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/stallions/*" element={<Stallions />} />
        <Route path="/workout-horses/:id" element={<WorkoutHorsePage />} />
        <Route path="/tv/workouts/:workoutId" element={<StayblzTV />} />
        <Route path="/auctions/*" element={<Auctions />} />
        <Route path="/auction/hips/:id" element={<CatalogPage />} />
        <Route path="/auction/catalog/built" element={<StayblzCatalogRoute />} />
        <Route path="/auction/catalog/horse/:horseId" element={<GeneratedCatalogRoute />} />
        <Route path="/sale-catalogs" element={<Navigate to="/auction/catalog/built" replace />} />
        <Route path="/auction/catalog/hip/:hipId" element={<CatalogLookupRoute />} />
        <Route path="/auction/catalog/:horseId/:pageId" element={<SaleCatalogRoute />} />
        <Route path="/tv" element={<StayblzTV />} />
        <Route path="/claim-game" element={<ClaimGame />} />
        <Route path="/challenge" element={<SupremeQChallenge />} />
        <Route path="/challenge/nominate" element={<SupremeQNominate />} />
        <Route path="/challenge/payouts" element={<SupremeQPayouts />} />
        <Route path="/ai" element={<StayblzAi />} />
        {/* Billing replaced the old "Subscription" page; its address still works. */}
        <Route path="/subscription" element={<Navigate to="/billing/plans" replace />} />
        <Route path="/billing/invoices/:id" element={<BillingInvoice />} />
        <Route path="/billing/:section?" element={<Billing />} />
        <Route path="/pay/:token" element={<PayLink />} />
        <Route
          path="/workspace/reproduction"
          element={
            <StableGate>
              <Reproduction />
            </StableGate>
          }
        />
        <Route
          path="/workspace/reproduction/mares/:horseId"
          element={
            <StableGate>
              <Reproduction />
            </StableGate>
          }
        />
        <Route
          path="/workspace/billing/*"
          element={
            <StableGate>
              <StableBilling />
            </StableGate>
          }
        />
        <Route path="/workspace" element={<StableWorkspace />} />
        <Route path="/workspace/barn-watch" element={<BarnWatch />} />
        <Route path="/workspace/barn-watch/:cameraId" element={<BarnWatch />} />
        <Route path="/barn-watch/:barnId" element={<BarnWatchLiveRedirect />} />
        <Route
          path="/workspace/virtual"
          element={
            <StableGate>
              <StableVirtualStayblz />
            </StableGate>
          }
        />
        <Route
          path="/inventory/:horseId"
          element={
            <StableGate>
              <InventoryHorse />
            </StableGate>
          }
        />
        <Route path="/workspace/horses" element={<Navigate to="/inventory" replace />} />
        <Route path="/workspace/inventory" element={<Navigate to="/inventory" replace />} />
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
            <Route path="/admin/care" element={<Navigate to="/administration" replace />} />
            <Route path="/admin/racing" element={<RacingAdmin />} />
            <Route path="/admin/racing/days/:id" element={<RaceDayEditor />} />
            <Route path="/admin/billing/:section?" element={<BillingAdmin />} />
            <Route path="/admin/auction" element={canUse(user, "superadmin") ? <AuctionAdmin /> : <StatusPage kind="not-found" />} />
            <Route path="/admin/hip-ai-paywall" element={<HipAiPaywallAdmin />} />
            <Route path="/admin/ai-usage" element={<AiUsageAdmin />} />
            <Route path="/admin/jameson" element={<JamesonAdmin />} />
            <Route path="/admin/reports" element={<ReportsAdmin />} />
            <Route path="/admin/nominations" element={<NominationsOn><NominationsAdmin /></NominationsOn>} />
            <Route path="/admin/nominations/forms/:raceId" element={<PayOn><NominationFormEditor /></PayOn>} />
          </>
        )}
        <Route
          path="/tasks"
          element={user?.teamTasks || canUse(user, "admin") ? <TeamTasks /> : <StatusPage kind="not-found" />}
        />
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
    </Suspense>
    </NotificationsProvider>
    </UpdatesProvider>
    </WorkspaceProvider>
  );
}