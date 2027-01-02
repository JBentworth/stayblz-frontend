import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { loadFeatures, useFeatures } from "../features/flags";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "../auth";
import { api } from "../api";
import { useTheme } from "../theme";
import Brand from "./Brand";
import Modal from "./Modal";
import { parseStatus as parseClaimStatus } from "../claim-game/parse";
import { useWorkspace } from "../workspace";
import ContextSwitcher from "./ContextSwitcher";
import { alignedContextId, contextChoices, defaultContextId, isBarnPath, pageForContextSwitch, readSavedContext, resolveContext, writeSavedContext } from "../nav/appContext";
import "./team.css";
import "./workspace.css";
import "./my-racing/my-racing.css";
import "./account/account.css";
import { canUse, roleLabel } from "./account/roles";
import PageLoading from "./ui/PageLoading";
import InstallNudge from "../install/InstallNudge";
import ErrorBoundary from "./status/ErrorBoundary";
import UpdatesPopup from "./updates/UpdatesPopup";
import { useUpdates } from "./updates/UpdatesContext";
import { useNotifications } from "../notifications/NotificationsContext";
import { NotificationBell, NotificationPrompt, NotificationToasts } from "../notifications/NotificationUI";
import { AlertOpenTracker, PushOptInPrompt } from "../alerts/AlertRuntime";
import { InstallButton } from "../install/InstallGuide";
import HeaderClock from "./HeaderClock";
import PaddockAlerts from "../notifications/PaddockAlerts";
import { CHAT_NAME } from "./messenger/brand";
import { PADDOCK_NAME } from "./paddock/brand";
import { useActiveCall } from "./paddock/engine/store";
import { VERSION_LABEL, VERSION_TITLE } from "../version";
import { isNavActive } from "./navActive";
import { LiveTvNavMark } from "./tv/LiveTvPill";
import { useLiveBroadcasts } from "../tv/useLiveBroadcasts";
import { useBarnWatchNav } from "../barn-watch/useBarnWatchNav";
import "./updates/updates.css";
import BottomBarCustomizer from "./BottomBarCustomizer";
import {
  allowedTabs,
  clearTabIds,
  readTabIds,
  TAB_EVENT,
  writeTabIds,
  type TabId,
} from "./tabBar";
import { AiProvider } from "../ai/context";
import { afterShellBadgeIdle } from "../shellIdle";
import { holdRouteReady, markRouteReady, whenRouteReady } from "../routeReady";
import { noteNavigationIntent } from "../lazyPages";
import { preloadForPath } from "../routePreload";
import { prefetchRouteData } from "../routeDataPrefetch";
import AiDrawer from "../ai/AiDrawer";
import StayblzAiOrb from "../ai/StayblzAiOrb";
import BackButton from "./ui/BackButton";
import InviteSheet from "../invite/InviteSheet";
import { peekListReturn } from "../listReturn";
import { useConfirm } from "./ui/Confirm";
import DialogHead from "./ui/DialogHead";
import { DIRECT_KINDS, SearchSuggestions, useQuickSearch, type Suggestion } from "./community/SearchSuggestions";
import { raceSearchPath } from "./community/quickSearchSources";
import AvatarFace from "./account/AvatarFace";
// Shown on other pages while a Paddock call is going; loads only when there is one.
const MiniCall = lazy(() => import("./paddock/MiniCall"));
// Glass shell — loaded last so it wins over the legacy workspace styles.
import "./layout-glass.css";

const ICON_PROPS = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const DashboardIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="3" width="8" height="10" rx="1.5" />
    <rect x="13" y="3" width="8" height="6" rx="1.5" />
    <rect x="13" y="11" width="8" height="10" rx="1.5" />
    <rect x="3" y="15" width="8" height="6" rx="1.5" />
  </svg>
);
const MessagesIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);
const VirtualIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const UserIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);
const EntriesIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M5 3v18" />
    <path d="M5 4h13l-3 4 3 4H5" />
  </svg>
);
const StatsIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M3 3v18h18" />
    <path d="M7 14l4-4 3 3 6-6" />
  </svg>
);
const StableIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.8l-5.8 3 1.1-6.4L2.6 9.8l6.5-.9z" />
  </svg>
);
const MarketIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
    <circle cx="7.5" cy="7.5" r="1.5" />
  </svg>
);
const ClaimIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M8 4h8a1 1 0 0 1 1 1v2H7V5a1 1 0 0 1 1-1z" />
    <path d="M7 7h10l-1 13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1L7 7z" />
    <path d="M10 11h4" />
  </svg>
);
const ChallengeIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M8 4h8v3a4 4 0 0 1-8 0V4z" />
    <path d="M8 5H5.5A2.5 2.5 0 0 0 8 8.5" />
    <path d="M16 5h2.5A2.5 2.5 0 0 1 16 8.5" />
    <path d="M12 11v3" />
    <path d="M9 20h6" />
    <path d="M10 14h4v3a2 2 0 0 1-4 0v-3z" />
  </svg>
);
const AuctionIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M6 3h9a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2z" />
    <path d="M9 8h6M9 12h6" />
  </svg>
);
const ReproIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    <path d="M6.2 6.2l2.1 2.1M15.7 15.7l2.1 2.1M17.8 6.2l-2.1 2.1M8.3 15.7l-2.1 2.1" />
  </svg>
);
/** A horse's head (Stayblz Stallions). */
const StallionIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M7 21c.4-4.3 2-6.6 4.4-8.6L8 11.2 6.3 13 4 11.4l4.6-6.2L9.4 2l3.4 3.1C17.7 7.6 20 12.4 19.3 21" />
    <path d="M10.6 7.4h.01" />
  </svg>
);
const TvIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="2.5" y="6" width="19" height="13" rx="2" />
    <path d="M8 2.5l4 3.5 4-3.5" />
  </svg>
);
/** Stacked database: Stayblz Data. */
const DataIcon = () => (
  <svg {...ICON_PROPS}>
    <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
    <path d="M4.5 5.5v13c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-13M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3" />
  </svg>
);
const FeedIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="3" width="18" height="7" rx="2" />
    <rect x="3" y="14" width="18" height="7" rx="2" />
    <path d="M7 6.5h6M7 17.5h4" />
  </svg>
);
/** Two people: the Members directory. */
const UsersIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
  </svg>
);
const HorseIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M4 20c0-6 2-10 7-12l3-4 1 3c3 1 5 4 5 7l-3 1-2-2-1 7" />
  </svg>
);
const NomIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="4" y="5" width="16" height="15" rx="2" />
    <path d="M8 3.5V7M16 3.5V7M4 10h16" />
  </svg>
);
/** Video camera: Stayblz Paddock (video meetings). */
const PaddockIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
    <path d="M15.5 10.5 21 7.5v9l-5.5-3" />
  </svg>
);
const SunIcon = () => (
  <svg {...ICON_PROPS} width={14} height={14} strokeWidth={2.2}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const MoonIcon = () => (
  <svg {...ICON_PROPS} width={14} height={14} strokeWidth={2.2}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);
const UpdatesIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z" />
    <path d="M16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);
const SubscriptionIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M2.5 10h19M6.5 15h4" />
  </svg>
);
const AlertsIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </svg>
);
const HelpIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
  </svg>
);
const MenuIcon = () => (
  <svg {...ICON_PROPS} width={20} height={20}>
    <path d="M4 7h16M4 12h10M4 17h16" />
  </svg>
);
const SearchIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
const ShareIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" />
  </svg>
);
/** Panel icon: a sidebar pane plus an arrow that flips with the collapsed state (via CSS). */
const SidebarIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M9 4v16" />
    <path className="gx-collapse-arrow" d="M15.5 10 13.5 12l2 2" />
  </svg>
);
const LogoutIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5M21 12H9" />
  </svg>
);

/** Pages with their own top bar (no shared Back bar). */
const OWN_BACK = (path: string) =>
  path === "/dashboard" ||
  path === "/workspace" ||
  path === "/community" ||
  path === "/pps" ||
  path.startsWith("/pps/") ||
  /^\/auctions\/[^/]+$/.test(path) ||
  /^\/marketplace\/[^/]+$/.test(path);
/** Switching between chats is one page, not a new one (no remount, no reload of the chat list). */
const pageKey = (path: string) => path.replace(/^\/(messages|team-messages)\/[^/]+$/, "/$1");
const countLabel = (n: number) => (n > 9 ? "9+" : String(n));
/** Chat pages and meetings run as a full-window app: no page padding, page bar, notices or footer. */
const APP_PAGE = (path: string) => /^\/(messages|team-messages)(\/|$)/.test(path) || /^\/paddock\/[a-z]{4}-[a-z]{4}$/.test(path);
/** An open conversation owns the bottom of the screen (composer), so the mobile tab bar steps aside. */
const CHAT_THREAD = (path: string) => /^\/(messages|team-messages)\/[^/]+$/.test(path);
const PP_PAGE = (path: string) => path === "/pps" || path.startsWith("/pps/");
const initialsOf = (name?: string) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase() || "?";

const DASHBOARD_ITEM = { to: "/dashboard", label: "Dashboard", icon: <DashboardIcon /> };
const GROUPS = [
  {
    label: "RACING",
    items: [
      { to: "/stayblz-data", label: "Entries & Results", icon: <DataIcon /> },
      { to: "/pps", label: "Past performances", icon: <EntriesIcon /> },
      { to: "/tv", label: "Stayblz TV", icon: <TvIcon /> },
      { to: "/claim-game", label: "Claim Game", icon: <ClaimIcon /> },
      { to: "/watch-groups", label: "Watch groups", icon: <ClaimIcon /> },
      { to: "/challenge", label: "Racing Challenge", icon: <ChallengeIcon /> },
    ],
  },
  {
    label: "MY BARN",
    items: [
      { to: "/account/horses", label: "My horses", icon: <HorseIcon /> },
      { to: "/my-racing", label: "Virtual Stayblz & notes", icon: <VirtualIcon /> },
    ],
  },
  {
    label: "BREEDING & SALES",
    items: [
      { to: "/stallions", label: "Stallions", icon: <StallionIcon /> },
      { to: "/marketplace", label: "Marketplace", icon: <MarketIcon /> },
      { to: "/auctions", label: "Auctions & Catalogs", icon: <AuctionIcon /> },
    ],
  },
  {
    label: "COMMUNITY",
    items: [
      { to: "/community", label: "Community", icon: <FeedIcon /> },
      { to: "/messages", label: CHAT_NAME, icon: <MessagesIcon /> },
      { to: "/paddock", label: PADDOCK_NAME, icon: <PaddockIcon /> },
      { to: "/community?tab=members", label: "Members", icon: <UsersIcon /> },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/account", label: "My account", icon: <UserIcon /> },
      { to: "/billing", label: "Billing", icon: <SubscriptionIcon />, sub: true },
      { to: "/updates", label: "Updates", icon: <UpdatesIcon />, sub: true },
      { to: "/faq", label: "Help & FAQ", icon: <HelpIcon />, sub: true },
    ],
  },
];
const TAB_ICONS: Record<TabId, ReactNode> = {
  dashboard: <DashboardIcon />,
  entries: <DataIcon />,
  claim: <ClaimIcon />,
  horses: <HorseIcon />,
  barnHorses: <HorseIcon />,
  nominations: <NomIcon />,
  feeds: <FeedIcon />,
  market: <MarketIcon />,
  auctions: <AuctionIcon />,
  chat: <MessagesIcon />,
  paddock: <PaddockIcon />,
  billing: <SubscriptionIcon />,
  tv: <TvIcon />,
  tasks: <TasksIcon />,
  publish: <EntriesIcon />,
  admin: <StatsIcon />,
};

function useClaimLive() {
  const [live, setLive] = useState<boolean | null>(null);
  useEffect(() => {
    let gone = false;
    const stopIdle = afterShellBadgeIdle(() => {
      api
        .get<unknown>("/api/claim-game/status", { background: true })
        .then((body) => {
          const parsed = parseClaimStatus(body);
          if (!gone) setLive(!!parsed && (parsed.available || parsed.complimentary));
        })
        .catch(() => {
          if (!gone) setLive(false);
        });
    });
    return () => {
      gone = true;
      stopIdle();
    };
  }, []);
  return live;
}

function LayoutFrame() {
  const claimLive = useClaimLive();
  const { active: stable, stables, select, error: stableError, loading: stablesLoading, reload: reloadStables } = useWorkspace();
  const { user, logout } = useAuth();
  const { unread: unreadUpdates } = useUpdates();
  const activeCall = useActiveCall();
  const unreadCount = unreadUpdates.length;
  // Unread chat counts come from the notifications poll (one request feeds badges and alerts).
  const { counts: chats } = useNotifications();
  const featureFlags = useFeatures();
  const showBarnOffice =
    stable?.role === "owner" || stable?.role === "manager" || (!!stableError && !stable);
  const [contextId, setContextId] = useState(() => defaultContextId(user?.profile?.racingRole, stables, readSavedContext(user?.id ?? "")));
  const choices = contextChoices(stables);
  const currentContext = resolveContext(choices, contextId, stables);
  const barnContext = currentContext.kind !== "personal" && !!stable;
  const showBarnWatch = useBarnWatchNav(stable?.id, barnContext);
  const tabChoices = useMemo(
    () =>
      allowedTabs({
        admin: canUse(user, "admin"),
        team: !!user?.teamTasks,
        nominations: featureFlags.nominationsCalendar,
        barn: barnContext,
      }),
    [user, featureFlags.nominationsCalendar, barnContext],
  );
  const [tabIds, setTabIds] = useState<TabId[]>(() => readTabIds(user?.id, tabChoices));
  useEffect(() => {
    const sync = () => setTabIds(readTabIds(user?.id, tabChoices));
    sync();
    window.addEventListener(TAB_EVENT, sync);
    return () => window.removeEventListener(TAB_EVENT, sync);
  }, [user?.id, tabChoices]);
  const mobileTabs = tabIds
    .map((id) => tabChoices.find((tab) => tab.id === id))
    .filter((tab): tab is (typeof tabChoices)[number] => !!tab);
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname;
  const search = location.search;
  const casual = stables.length === 0 && !stablesLoading && !stableError;
  const holdPersonal = useRef(false);
  useEffect(() => {
    if (holdPersonal.current || contextId === "personal") return;
    const next = alignedContextId(contextId, stable?.id ?? null, stables);
    if (next && next !== contextId) {
      setContextId(next);
      writeSavedContext(user?.id ?? "", next);
    }
  }, [contextId, stable?.id, stables, user?.id]);
  useEffect(() => {
    const saved = readSavedContext(user?.id ?? "");
    const next = holdPersonal.current || saved === "personal"
      ? "personal"
      : alignedContextId(saved, stable?.id ?? null, stables) || defaultContextId(user?.profile?.racingRole, stables, saved);
    setContextId((current) => {
      if (holdPersonal.current || current === "personal") return current === "personal" || holdPersonal.current ? "personal" : current;
      if (next && choices.some((choice) => choice.id === next)) return next;
      if (current !== "personal" && choices.some((choice) => choice.id === current)) return current;
      return next;
    });
  }, [choices, stables, user?.id, user?.profile?.racingRole, stable?.id]);
  function chooseContext(id: string) {
    holdPersonal.current = id === "personal";
    const dest = pageForContextSwitch(id, path);
    // Leave the barn URL first so the deep-link effect cannot force the barn back.
    if (dest && dest !== path) navigate(dest);
    setContextId(id);
    writeSavedContext(user?.id ?? "", id);
    const choice = choices.find((item) => item.id === id);
    if (choice?.stableId) select(choice.stableId);
  }
  const navGroups = GROUPS.map((group) => {
    let items = group.items;
    if (group.label === "RACING") {
      items = items.filter((item) => item.to !== "/watch-groups" || featureFlags.horseWatchGroups);
    }
    if (group.label === "MY BARN") {
      items = items.flatMap((item) => {
        if (item.to !== "/account/horses") return [item];
        if (!barnContext) return [{ ...item, label: "My horses" }];
        return [
          { ...item, to: "/inventory", label: "Barn horses" },
          { ...item, to: "/account/horses", label: "My horses" },
        ];
      });
      const extras: typeof items = [];
      if (barnContext && showBarnOffice) extras.push({ to: "/workspace/billing", label: "Barn office", icon: <SubscriptionIcon /> });
      if (barnContext && featureFlags.reproduction) extras.push({ to: "/workspace/reproduction", label: "Reproduction", icon: <ReproIcon /> });
      if ((barnContext && showBarnWatch) || (!barnContext && showBarnWatch)) extras.push({ to: "/workspace/barn-watch", label: "Barn Watch", icon: <TvIcon /> });
      if (barnContext) extras.push({ to: "/team-messages", label: "Chat", icon: <MessagesIcon /> });
      if (barnContext) extras.push({ to: "/stables", label: "Barn team", icon: <StableIcon /> });
      if (featureFlags.nominationsCalendar) extras.push({ to: "/nominations", label: "Nominations", icon: <NomIcon /> });
      const at = Math.max(
        items.findIndex((item) => item.to === "/inventory"),
        items.findIndex((item) => item.to === "/account/horses"),
      );
      items.splice(at + 1, 0, ...extras);
    }
    if (group.label === "Account") {
      items = [...items, { to: "/account/notifications", label: "Notifications", icon: <AlertsIcon /> }];
    }
    return { ...group, items };
  });
  const navBadge: Record<string, number> = {
    "/messages": chats.personal + chats.requests,
    "/team-messages": chats.team,
  };
  useLayoutEffect(() => {
    if (path.startsWith("/claim-game")) holdRouteReady();
    else markRouteReady();
  }, [path]);
  const navActive = (to: string) => isNavActive(to, path, search);
  useEffect(() => {
    if (!stable) return;
    if (holdPersonal.current) {
      if (!isBarnPath(path) || contextId !== "personal") holdPersonal.current = false;
      else return;
    }
    // Deep links onto a barn page still open that barn. A Personal choice holds until the barn URL is left.
    if (isBarnPath(path) && contextId === "personal") chooseContext(stable.id);
  }, [path, stable, contextId]);
  const liveTv = useLiveBroadcasts();
  const [open, setOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("stayblz.sidebar") === "collapsed";
    } catch {
      return false;
    }
  });
  const [theme, toggleTheme] = useTheme();
  const isDark = theme === "dark";
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // Live member and horse suggestions under the search box.
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [scrolled, setScrolled] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const stop = whenRouteReady(() => {
      void loadFeatures();
    });
    return stop;
  }, []);

  // Warm the destination as soon as a link is aimed at, and keep background page
  // downloads from competing with the click that is about to change route.
  useEffect(() => {
    const warm = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      if (event.type === "pointerdown" || event.type === "click") noteNavigationIntent();
      preloadForPath(href);
      prefetchRouteData(href);
    };
    document.addEventListener("pointerdown", warm, true);
    document.addEventListener("pointerenter", warm, true);
    document.addEventListener("focusin", warm);
    return () => {
      document.removeEventListener("pointerdown", warm, true);
      document.removeEventListener("pointerenter", warm, true);
      document.removeEventListener("focusin", warm);
    };
  }, []);

  // Press "/" anywhere (outside a text field) to jump to search.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      event.preventDefault();
      setSearchOpen(true);
      searchRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  // Press "[" (outside a text field) to collapse or expand the sidebar.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "[" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      setCollapsed((v) => !v);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  // On phones the search field is hidden until opened; focus it once it is on screen.
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  // The header gets a stronger glass once content scrolls underneath it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const [notice, setNotice] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
    setSuggestOpen(false);
    setNotice("");
    const pending = peekListReturn();
    const href = `${location.pathname}${location.search}`;
    if (!pending || pending.href !== href) window.scrollTo(0, 0);
  }, [path]);
  useEffect(() => {
    try {
      localStorage.setItem(
        "stayblz.sidebar",
        collapsed ? "collapsed" : "expanded",
      );
    } catch {
      /* Layout still works. */
    }
  }, [collapsed]);
  // The menu is taller than most screens: bring the current page's item into view inside the menu (never scrolls the page).
  const sideScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = sideScroll.current;
    const item = box?.querySelector<HTMLElement>(".gx-nav-item.active");
    if (!box || !item) return;
    const view = box.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (!at.height) return;
    if (at.top < view.top) box.scrollTop -= view.top - at.top + 12;
    else if (at.bottom > view.bottom) box.scrollTop += at.bottom - view.bottom + 12;
  }, [path, search, collapsed, featureFlags.nominationsCalendar, showBarnOffice, showBarnWatch]);
  const suggestions = useQuickSearch(query, suggestOpen);
  function pickSuggestion(item: Suggestion) {
    setSuggestOpen(false);
    setActiveSuggestion(-1);
    setSearchOpen(false);
    if (DIRECT_KINDS.includes(item.kind)) setQuery("");
    searchRef.current?.blur();
    navigate(item.to);
  }
  const confirm = useConfirm();
  async function handleLogout() {
    if (signingOut) return;
    const sure = await confirm({
      title: "Log out of Stayblz?",
      message: "You'll need your email and password to sign in again on this device. Unsent drafts for this account are removed.",
      confirmLabel: "Log out",
      cancelLabel: "Stay signed in",
    });
    if (!sure) return;
    setOpen(false);
    setSigningOut(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (reason) {
      setLogoutError(
        reason instanceof Error
          ? reason.message
          : "Sign-out could not be confirmed. Please try again.",
      );
    } finally {
      setSigningOut(false);
    }
  }
  async function share() {
    setNotice("");
    // Share the overview, never account details or private conversation URLs.
    const url = `${window.location.origin}/dashboard`;
    try {
      if (navigator.share)
        await navigator.share({ title: "Stayblz racing overview", url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("Overview link copied.");
      }
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setNotice(
          "Sharing is unavailable. Copy the overview address from your browser.",
        );
    }
  }

  const badge = (n: number | undefined) =>
    n && n > 0 ? (
      <span className="gx-badge" aria-hidden="true">
        {countLabel(n)}
      </span>
    ) : null;
  const itemClass = ({ isActive }: { isActive: boolean }) =>
    `gx-nav-item${isActive ? " active" : ""}`;
  const closeMenu = () => setOpen(false);

  const navigation = (
    <nav className="gx-nav" aria-label="Main">
      <ContextSwitcher
        choices={choices}
        activeId={currentContext.id}
        onSelect={chooseContext}
        casual={casual}
        loading={stablesLoading}
        loadError={stableError}
        onRetry={() => void reloadStables()}
      />
      {barnContext ? (
        <Link
          className={itemClass({ isActive: navActive("/workspace") })}
          aria-current={navActive("/workspace") ? "page" : undefined}
          to="/workspace"
          aria-label="Barn home"
          title="Barn home"
          onClick={closeMenu}
        >
          <span className="gx-nav-icon"><StableIcon /></span>
          <span className="gx-label">Barn home</span>
        </Link>
      ) : null}
      <Link
        to={DASHBOARD_ITEM.to}
        aria-current={navActive(DASHBOARD_ITEM.to) ? "page" : undefined}
        aria-label={DASHBOARD_ITEM.label}
        title={collapsed ? DASHBOARD_ITEM.label : undefined}
        className={itemClass({ isActive: navActive(DASHBOARD_ITEM.to) })}
        onClick={closeMenu}
      >
        <span className="gx-nav-icon">{DASHBOARD_ITEM.icon}</span>
        <span className="gx-label">{DASHBOARD_ITEM.label}</span>
      </Link>
      {navGroups.map((g) => (
        <Fragment key={g.label}>
          <div className="gx-nav-group">
            <span className="gx-label">{g.label}</span>
          </div>
          {g.items.map((item) => {
            const active = navActive(item.to);
            return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              aria-label={
                item.to === "/tv" && liveTv.anyLive
                  ? `${item.label} (live)`
                  : item.to === "/updates" && unreadCount
                    ? `${item.label} (${unreadCount} new ${unreadCount === 1 ? "post" : "posts"})`
                    : navBadge[item.to]
                      ? `${item.label} (${navBadge[item.to]} unread)`
                      : item.label
              }
              title={collapsed ? item.label : undefined}
              className={`${itemClass({ isActive: active })}${"sub" in item && item.sub ? " gx-nav-sub" : ""}`}
              onClick={closeMenu}
            >
              <span className="gx-nav-icon">{item.icon}</span>
              <span className="gx-label">{item.label}</span>
              {"pro" in item && item.pro && claimLive === false ? (
                <span className="gx-soon" aria-hidden="true">Soon</span>
              ) : null}
              {"pro" in item && item.pro ? <span className="cg-nav-pro" aria-hidden="true">PRO</span> : null}
              {item.to === "/tv" && liveTv.anyLive ? <LiveTvNavMark collapsed={collapsed} /> : null}
              {item.to === "/updates" ? badge(unreadCount) : badge(navBadge[item.to])}
            </Link>
            );
          })}
        </Fragment>
      ))}
      {(user?.teamTasks || canUse(user, "admin")) && (
        <>
          <div className="gx-nav-group">
            <span className="gx-label">{canUse(user, "admin") ? "Admin" : "Team"}</span>
          </div>
          <Link
            className={itemClass({ isActive: navActive("/tasks") })}
            aria-current={navActive("/tasks") ? "page" : undefined}
            to="/tasks"
            aria-label="Team tasks"
            title="Team tasks"
            onClick={closeMenu}
          >
            <span className="gx-nav-icon"><TasksIcon /></span>
            <span className="gx-label">Team tasks</span>
          </Link>
          {canUse(user, "admin") && (
            <>
              <Link
                className={itemClass({ isActive: navActive("/admin/racing") })}
                aria-current={navActive("/admin/racing") ? "page" : undefined}
                to="/admin/racing"
                aria-label="Publish racing"
                title="Publish racing"
                onClick={closeMenu}
              >
                <span className="gx-nav-icon"><EntriesIcon /></span>
                <span className="gx-label">Publish racing</span>
              </Link>
              <Link
                className={itemClass({ isActive: navActive("/administration") })}
                aria-current={navActive("/administration") ? "page" : undefined}
                to="/administration"
                aria-label="Administration"
                title="Administration"
                onClick={closeMenu}
              >
                <span className="gx-nav-icon"><StatsIcon /></span>
                <span className="gx-label">Administration</span>
              </Link>
            </>
          )}
        </>
      )}
    </nav>
  );

  const showTabbar = !CHAT_THREAD(path);
  const isApp = APP_PAGE(path);

  return (
    <div
      data-theme={isDark ? "dark" : "light"}
      className={[
        "gx-shell",
        collapsed && "is-collapsed",
        PP_PAGE(path) && "ws-pp-page",
        showTabbar && "has-tabbar",
        isApp && "is-app-page",
        featureFlags.uxPolish1222 && "is-ux-polish",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Ambient light: soft colour fields and a faint data grid behind the glass. */}
      <div className="gx-ambient" aria-hidden="true">
        <span className="gx-orb gx-orb-a" />
        <span className="gx-orb gx-orb-b" />
        <span className="gx-orb gx-orb-c" />
        <span className="gx-grid" />
      </div>

      <a className="gx-skip" href="#workspace-content">
        Skip to content
      </a>

      <div className="gx-progress" key={pageKey(path)} aria-hidden="true" />

      <header className={`gx-header gx-glass${scrolled ? " is-scrolled" : ""}${searchOpen ? " is-searching" : ""}`}>
        <button
          type="button"
          className="gx-icon-btn gx-mobile-only"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
        >
          <MenuIcon />
        </button>
        {!OWN_BACK(path) && <BackButton iconOnly className="gx-mobile-back gx-mobile-only" />}
        <Link className="gx-brand" to="/dashboard" aria-label="Stayblz overview">
          <span className="gx-brand-mark">
            <Brand />
          </span>
          <span className="gx-brand-text">
            STAYBLZ<small>THE RACING LEDGER</small>
          </span>
          <em className="gx-version" title={VERSION_TITLE}>
            {VERSION_LABEL}
          </em>
        </Link>

        <form
          id="gx-search"
          className={`gx-search${searchOpen ? " is-open" : ""}${suggestOpen && query.trim().length >= 2 ? " is-suggesting" : ""}`}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            // A single member or horse match (anywhere it was found) opens it straight away.
            const direct = suggestions.items.filter((i) => DIRECT_KINDS.includes(i.kind));
            if (activeSuggestion >= 0 && suggestions.items[activeSuggestion]) return pickSuggestion(suggestions.items[activeSuggestion]);
            if (featureFlags.searchUpcomingEntries1223 && query.trim().length >= 2) {
              setSearchOpen(false);
              setSuggestOpen(false);
              searchRef.current?.blur();
              navigate(raceSearchPath(query.trim()));
              return;
            }
            if (direct.length === 1 && !suggestions.loading) return pickSuggestion(direct[0]);
            setSearchOpen(false);
            setSuggestOpen(false);
            searchRef.current?.blur();
            navigate(
              `/dashboard${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
            );
          }}
        >
          <span className="gx-search-icon">
            <SearchIcon />
          </span>
          <input
            ref={searchRef}
            role="combobox"
            aria-label="Search members, horses and racing records"
            aria-keyshortcuts="/"
            aria-autocomplete="list"
            aria-expanded={suggestOpen && query.trim().length >= 2}
            aria-controls="gx-suggest"
            aria-activedescendant={activeSuggestion >= 0 ? `gx-suggest-opt-${activeSuggestion}` : undefined}
            placeholder="Search members, horses, races…"
            title="Search (shortcut: /)"
            value={query}
            autoComplete="off"
            onFocus={() => setSuggestOpen(true)}
            onBlur={(e) => {
              const next = e.relatedTarget;
              if (next instanceof Node && e.currentTarget.closest("form")?.contains(next)) return;
              setSuggestOpen(false);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSuggestOpen(true);
              setActiveSuggestion(-1);
            }}
            onKeyDown={(e) => {
              const count = suggestions.items.length;
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && count && suggestOpen) {
                e.preventDefault();
                setActiveSuggestion((i) => (e.key === "ArrowDown" ? (i + 1) % count : i <= 0 ? count - 1 : i - 1));
              } else if (e.key === "Escape") {
                if (suggestOpen && query.trim().length >= 2) {
                  setSuggestOpen(false);
                  setActiveSuggestion(-1);
                } else {
                  setSearchOpen(false);
                  e.currentTarget.blur();
                }
              }
            }}
            type="search"
            maxLength={120}
            enterKeyHint="search"
          />
          <kbd className="gx-kbd" aria-hidden="true">/</kbd>
          <button type="submit" className="gx-search-go">
            Search
          </button>
          {suggestOpen && (
            <SearchSuggestions
              id="gx-suggest"
              query={query}
              results={suggestions.results}
              items={suggestions.items}
              loading={suggestions.loading}
              failed={suggestions.failed}
              onRetry={suggestions.retry}
              catalogStatus={suggestions.catalogStatus}
              catalogFailed={suggestions.catalogFailed}
              publishedFailed={suggestions.publishedFailed}
              entriesPending={suggestions.entriesPending}
              entriesFailed={suggestions.entriesFailed}
              active={activeSuggestion}
              onHover={setActiveSuggestion}
              onPick={pickSuggestion}
            />
          )}
        </form>

        <div className="gx-actions">
          <button
            type="button"
            className="mi-invite-btn"
            onClick={() => setInviteOpen(true)}
            aria-haspopup="dialog"
            aria-label="Invite"
            title="Invite"
          >
            <svg
              className="mi-invite-icon"
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M19 8v6M22 11h-6" />
            </svg>
            <span className="mi-invite-label">Invite</span>
          </button>
          <HeaderClock />
          <button
            type="button"
            id="header-search"
            className="gx-icon-btn gx-search-toggle gx-mobile-only"
            aria-label={searchOpen ? "Close search" : "Open search"}
            aria-expanded={searchOpen}
            aria-controls="gx-search"
            onClick={() => setSearchOpen((open) => !open)}
          >
            <SearchIcon />
          </button>
          <InstallButton variant="icon" />
          <NotificationBell />
          <button
            type="button"
            className="gx-icon-btn gx-hide-sm"
            onClick={share}
            aria-label="Share overview"
            title="Share overview"
          >
            <ShareIcon />
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            className="gx-theme"
            onClick={toggleTheme}
            aria-label="Dark mode"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            <span className="gx-theme-track" aria-hidden="true">
              <SunIcon />
              <MoonIcon />
            </span>
            <span className="gx-theme-knob" aria-hidden="true">
              {isDark ? <MoonIcon /> : <SunIcon />}
            </span>
          </button>
          <Link to="/account" className="gx-account gx-hide-sm" aria-label="Your account">
            <span className="gx-avatar"><AvatarFace id={user?.id}>{initialsOf(user?.displayName)}</AvatarFace></span>
            <span className="gx-account-text">
              {user?.displayName}
              <small>My account</small>
            </span>
          </Link>
        </div>
      </header>

      <aside className="gx-sidebar gx-glass" aria-label="Workspace navigation">
        {/* Collapse control lives in the sidebar's own header row, aligned with the menu. */}
        <div className="gx-side-head">
          <span className="gx-label gx-side-title">
            <span className="gx-side-led" aria-hidden="true" />
            Navigation
          </span>
          <button
            type="button"
            className="gx-collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-keyshortcuts="["
            title={`${collapsed ? "Expand" : "Collapse"} sidebar  [`}
          >
            <SidebarIcon />
          </button>
        </div>
        <div className="gx-side-scroll" ref={sideScroll}>{navigation}</div>
        <div className="gx-side-bottom">
          <button
            type="button"
            className="gx-nav-item gx-logout"
            onClick={handleLogout}
            disabled={signingOut}
            title="Log out"
          >
            <span className="gx-nav-icon"><LogoutIcon /></span>
            <span className="gx-label">
              {signingOut ? "Signing out…" : "Log out"}
            </span>
          </button>
        </div>
        {/* The sidebar's edge: click anywhere along it to collapse or expand. */}
        <button
          type="button"
          className="gx-edge"
          tabIndex={-1}
          aria-hidden="true"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed(!collapsed)}
        />
      </aside>

      {open && (
        <Modal label="Navigation" className="modal-drawer gx-drawer-modal" onClose={closeMenu}>
          <div className="gx-drawer" data-theme={isDark ? "dark" : "light"}>
            <DialogHead title="Menu" kicker="Stayblz" onClose={closeMenu} closeLabel="Close menu" />
            <Link to="/account" className="gx-drawer-account" onClick={closeMenu}>
              <span className="gx-avatar"><AvatarFace id={user?.id}>{initialsOf(user?.displayName)}</AvatarFace></span>
              <span className="gx-account-text">
                {user?.displayName ?? "Your account"}
                <small>View account &amp; security</small>
              </span>
            </Link>
            {navigation}
            <div className="gx-drawer-actions">
              <button
                type="button"
                className="gx-pill gx-customize-pill"
                onClick={() => {
                  closeMenu();
                  setCustomizeOpen(true);
                }}
              >
                Customize bottom bar
              </button>
              <InstallButton variant="pill" label="Install app" />
              <button
                type="button"
                className="gx-pill"
                onClick={() => {
                  closeMenu();
                  setInviteOpen(true);
                }}
              >
                Invite
              </button>
              <button type="button" className="gx-pill" onClick={share}>
                <ShareIcon /> Share
              </button>
              <button
                type="button"
                className="gx-pill gx-pill-danger"
                onClick={handleLogout}
                disabled={signingOut}
              >
                <LogoutIcon /> {signingOut ? "Signing out…" : "Log out"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {inviteOpen && <InviteSheet onClose={() => setInviteOpen(false)} />}

      <main
        id="workspace-content"
        className={`gx-main${isApp ? " is-app" : ""}`}
        tabIndex={-1}
      >
        {!isApp && <InstallNudge />}
        {notice && (
          <p className="gx-alert gx-alert-info" role="status">
            {notice}
          </p>
        )}
        {logoutError && (
          <p className="gx-alert gx-alert-error" role="alert">
            {logoutError}
          </p>
        )}
        {user?.actingRole && (
          <p className="gx-alert gx-alert-role" role="status">
            <span>
              You're viewing Stayblz as <strong>{roleLabel(user.actingRole)}</strong>. Your{" "}
              {roleLabel(user.platformRole)} tools are hidden.
            </span>
            <Link to="/account/security">Switch view</Link>
          </p>
        )}
        <div id="shell-note-slot" className="shell-note-slot" />
        <div
          className="gx-content"
          key={
            ["/workspace", "/inventory", "/tracker", "/team-messages"].includes(
              pageKey(path),
            ) || path.startsWith("/workspace/barn-watch")
              ? (stable?.id ?? "no-stable")
              : "personal"
          }
        >
          {/* A crash in one page keeps the menu working; changing page resets it.
              The wrapper replays a short entrance animation on every navigation. */}
          <ErrorBoundary key={pageKey(path)}>
            {!OWN_BACK(path) && !isApp && (
              <div className="gx-pagebar">
                <BackButton />
              </div>
            )}
            <div className="ws-page gx-page">
              <PushOptInPrompt />
              {/* A page whose file is still arriving: the menu stays, a quiet placeholder holds its place. */}
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </div>
          </ErrorBoundary>
        </div>
        {!isApp && (
          <footer className="gx-footer gx-glass">
            <span className="gx-footer-brand">
              <b>STAYBLZ</b>
              <span>Know the horse. Read the race.</span>
            </span>
            <span className="gx-footer-links">
              <Link to="/updates">Updates</Link>
              <Link to="/faq">Help &amp; FAQ</Link>
              <Link to="/support">Support</Link>
              <Link to="/status">Status</Link>
              <Link to="/terms">Terms of Service</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/delete-account">Delete account</Link>
            </span>
          </footer>
        )}
      </main>

      {/* Portalled to <body>: iPhone Safari can pin position:fixed to .gx-shell
          (display:grid + isolation) so the tab bar rides up with a long page. */}
      {showTabbar &&
        createPortal(
          <>
            <nav
              className="gx-tabbar gx-glass gx-layer"
              data-theme={isDark ? "dark" : "light"}
              aria-label="Quick navigation"
            >
              {mobileTabs.map((tab) => (
                <Link
                  key={tab.id}
                  to={tab.to}
                  aria-current={navActive(tab.to) ? "page" : undefined}
                  className={`gx-tab${navActive(tab.to) ? " active" : ""}`}
                  aria-label={
                    navBadge[tab.to]
                      ? `${tab.name} (${navBadge[tab.to]} unread)`
                      : tab.name
                  }
                >
                  <span className="gx-tab-icon">
                    {TAB_ICONS[tab.id]}
                    {badge(navBadge[tab.to])}
                  </span>
                  <span className="gx-tab-label">{tab.label}</span>
                </Link>
              ))}
              <button
                type="button"
                className={`gx-tab${open ? " active" : ""}`}
                onClick={() => setOpen(true)}
                aria-label={unreadCount ? `Menu (${unreadCount} new updates)` : "Menu"}
              >
                <span className="gx-tab-icon">
                  <MenuIcon />
                  {badge(unreadCount)}
                </span>
                <span className="gx-tab-label">Menu</span>
              </button>
            </nav>
            <div
              className="gx-tabbar-safe gx-layer"
              data-theme={isDark ? "dark" : "light"}
              aria-hidden="true"
            />
          </>,
          document.body,
        )}

      <BottomBarCustomizer
        open={customizeOpen}
        choices={tabChoices}
        value={tabIds}
        dark={isDark}
        onClose={() => setCustomizeOpen(false)}
        onSave={(ids) => {
          writeTabIds(user?.id, ids);
          setTabIds(ids);
          setCustomizeOpen(false);
        }}
        onReset={() => {
          clearTabIds(user?.id);
          setTabIds(readTabIds(user?.id, tabChoices));
          setCustomizeOpen(false);
        }}
      />

      <UpdatesPopup />
      <NotificationToasts />
      <PaddockAlerts />
      <NotificationPrompt />
      <AlertOpenTracker />
      {activeCall && (
        <Suspense fallback={null}>
          <MiniCall />
        </Suspense>
      )}
      <StayblzAiOrb />
      <AiDrawer />
    </div>
  );
}

export default function Layout() {
  return (
    <AiProvider>
      <LayoutFrame />
    </AiProvider>
  );
}

/** Team tasks (admins + QA): a checklist. */
function TasksIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="3.5" width="16" height="17" rx="3" />
      <path d="m8 9 1.6 1.6L12.5 7.6M8 15l1.6 1.6 2.9-3M14.5 9h2M14.5 15h2" />
    </svg>
  );
}
