import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Page, type Request } from "@playwright/test";

/**
 * Walks public and signed-in screens at phone, tablet, and desktop widths.
 * Flags horizontal overflow and interactive controls whose tap point is covered
 * by another control or by fixed/sticky chrome (header, tab bar, sheets).
 */

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const PERSON = "33333333-3333-4333-8333-333333333333";
const STALLION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SALE = "sale-tb";
const CHAT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const WIDTHS = [390, 768, 1280, 1440] as const;
const OUT = "/tmp/ui-audit";

const user = {
  id: ME,
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: {
    firstName: "Member",
    lastName: "User",
    country: "US",
    racingRole: "owner",
    communityRoles: ["owner"],
    organisation: "North Barn",
    city: "Lexington",
    bio: "Quarter horses and the morning work.",
  },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-12-01T00:00:00Z", updatesPopup: false, theme: "light" },
};

const person = {
  id: ME,
  name: "Member User",
  headline: "Owner · North Barn",
  me: true,
  horses: 1,
  starts: 4,
  wins: 1,
  earningsCents: 86400_00,
  followers: 12,
  followingCount: 3,
  posts: 2,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
  lastActive: "2026-12-12T18:00:00Z",
  joinedAt: "2026-06-01T00:00:00Z",
};

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Jes Golden",
  breed: "Quarter Horse",
  sex: "filly",
  color: "Black",
  foaledYear: 2024,
  sire: "Golden Boi",
  dam: "Jess Mas",
  status: "training",
  trainer: "North Barn",
  location: "Lexington, Kentucky",
  description: "A black filly in training at North Barn.",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 2, wins: 1, places: 0, shows: 1, earningsCents: 12000_00, lastRace: "2026-11-02" },
  images: [],
  records: [
    {
      id: "rec-1",
      raceDate: "2026-11-02",
      track: "Los Alamitos",
      raceName: "Allowance",
      distance: "350y",
      surface: "dirt",
      finish: 1,
      fieldSize: 8,
      earningsCents: 8000_00,
      notes: "",
    },
  ],
  owner: { id: ME, name: "Member User", headline: "Owner", isFollowing: false, me: true },
  createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

const feedPost = {
  id: "post-1",
  kind: "update",
  body: "Jes Golden galloped out well after a :21.4 work this morning.",
  result: null,
  visibility: "members",
  shareable: false,
  createdAt: "2026-12-12T15:00:00Z",
  editedAt: null,
  mine: true,
  author: { id: ME, name: "Member User", headline: "Owner · North Barn" },
  horse: { id: HORSE, name: "Jes Golden", breed: "Quarter Horse", status: "training", coverImageId: null },
  images: [],
  likes: 3,
  liked: false,
  comments: 1,
};

const docs = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "registration",
      documents: [
        {
          key: "aqha_registration_application",
          title: "REGISTRATION APPLICATION",
          category: "registration",
          whoSigns: "The recorded owner signs.",
          notarizationRequired: false,
          submission: { methods: ["mail", "email"], methodTypes: ["mail", "email"], mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168", email: "registry@example.test" },
          fees: [{ label: "Registration", amountUsd: 50 }],
          feeNote: null,
          prefill: { total: 12, filled: 6, missing: ["Microchip"] },
          filing: null,
        },
      ],
    },
  ],
};

const listing = {
  id: "list-1",
  name: "Bay Gelding",
  price: 45000,
  breed: "thoroughbred",
  discipline: "flat-racing",
  type: "racehorse",
  gender: "gelding",
  color: "bay",
  age: 4,
  heightIn: 66,
  location: "Lexington, Kentucky",
  sellerName: "Alice Seller",
  mine: false,
  createdAt: "2026-11-10T12:00:00Z",
  updatedAt: "2026-11-10T12:00:00Z",
};

const stallionCard = {
  id: STALLION,
  name: "Panther Island",
  breed: "thoroughbred",
  foaled: 2016,
  color: "Bay",
  heightIn: 64,
  country: "US",
  sire: "Sample Sire",
  dam: "Sample Dam",
  damSire: "Sample Damsire",
  farm: "North Barn",
  location: "Lexington, Kentucky",
  region: "US",
  seasonYear: 2026,
  fee: 1500000,
  feeCurrency: "USD",
  feeTerms: "LFG",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2020,
  inquiriesOpen: true,
  saves: 2,
  saved: false,
  media: [],
  raceRecord: { starts: 12, wins: 4, places: 2, shows: 1, earnings: 420000, currency: "USD" },
};

const conversation = {
  id: CHAT,
  kind: "direct",
  title: "Alex Trainer",
  participants: ["Alex Trainer"],
  participantIds: [PERSON],
  otherId: PERSON,
  createdBy: ME,
  lastMessage: "She cooled out fine.",
  lastMessageMine: false,
  lastMessageAt: "2026-12-12T16:00:00Z",
  lastStatus: null,
  unread: true,
  request: false,
  waiting: false,
  canInvite: false,
  pinned: false,
  archived: false,
  muted: false,
  folderId: null,
  active: false,
};

const updatePost = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "faster-racecards",
  kind: "update",
  title: "Faster racecards",
  summary: "Racecards open quicker.",
  items: [{ tag: "new", text: "A brand-new racecard filter." }],
  version: "0.36",
  audience: "public",
  pinned: false,
  popup: false,
  status: "published",
  publishedAt: "2026-12-01T08:00:00Z",
  authorLabel: "Stayblz team",
  updatedAt: "2026-12-01T08:00:00Z",
  readMinutes: 1,
  hasBody: true,
  body: "Racecards now open without the extra wait.",
};

type Finding = {
  screen: string;
  path: string;
  width: number;
  where: string;
  kind: "overflow" | "overlap" | "small-target" | "error";
  detail: string;
};

const MEASURE = (phase: "start" | "end") => {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const problems: string[] = [];
  const docOverflow = Math.max(0, document.documentElement.scrollWidth - vw);
  if (docOverflow > 1) problems.push(`page is ${docOverflow}px wider than the screen`);

  const labelOf = (el: Element) => {
    const text = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("title") || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
    return `${el.tagName.toLowerCase()}${text ? ` "${text}"` : ""}`;
  };
  const shown = (el: Element) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0 || s.pointerEvents === "none") return false;
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  };
  const layer = document.querySelector(".fw, .pdf-preview, .sc-find-layer, .mx-has-thread .mx-thread-pane, .modal-overlay");
  const layerOpen = !!layer && shown(layer) && layer.getBoundingClientRect().width > vw * 0.8;
  const scope: ParentNode = layerOpen && layer ? layer : document;

  if (phase === "end" && !layerOpen) {
    const bars = [...document.querySelectorAll(".gx-tabbar, .sc-tools")].filter(shown);
    for (const el of scope.querySelectorAll("a[href], button, input:not([type='hidden']), textarea, select, summary")) {
      if (!shown(el) || el.closest(".gx-tabbar, .sc-tools")) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
      const x = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1);
      const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 1), vh - 1);
      const top = document.elementFromPoint(x, y);
      if (!top || el.contains(top) || top.contains(el)) continue;
      const bar = bars.find((item) => item.contains(top));
      if (bar) problems.push(`${labelOf(el)} stays under ${bar.classList.contains("gx-tabbar") ? "the tab bar" : "the catalog tools"}`);
      if (problems.length > 8) break;
    }
  }

  if (phase === "start") {
    const header = document.querySelector(".gx-header, .pg-header, .au-top");
    if (header && shown(header) && !layerOpen && window.scrollY < 2) {
      const hb = header.getBoundingClientRect().bottom;
      for (const el of scope.querySelectorAll(".eyebrow, h1, a[href], button, input:not([type='hidden']), textarea, summary")) {
        if (!shown(el) || header.contains(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom < hb + 1 || r.top >= hb) continue;
        problems.push(`${labelOf(el)} is clipped under the header`);
        if (problems.length > 6) break;
      }
    }
    const panel = document.querySelector(".gx-page, .au-main, .sc-page");
    if (panel && !layerOpen) {
      const text = (panel.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 12) problems.push("main panel has no visible content");
    }
    for (const row of document.querySelectorAll(".section-nav, .auc-tabs, .care-tabs, .cm-seg, .gd-seg, [role='tablist']")) {
      if (!shown(row)) continue;
      const kids = [...row.children].filter((el) => shown(el) && el.getBoundingClientRect().width > 8);
      if (kids.length < 3) continue;
      const tops = kids.map((el) => Math.round(el.getBoundingClientRect().top / 4) * 4);
      const last = tops[tops.length - 1];
      const alone = tops.filter((top) => top === last).length === 1 && tops.some((top) => top !== last);
      if (alone) problems.push(`last tab sits alone: ${labelOf(kids[kids.length - 1])}`);
    }
    if (window.innerWidth <= 900 && !layerOpen) {
      const chip = document.querySelector(".gx-pagebar");
      const arrow = document.querySelector(".gx-mobile-back");
      if (chip && shown(chip) && arrow && shown(arrow)) problems.push("page back chip duplicates the header arrow");
    }
    for (const el of document.querySelectorAll("h1, h2, h3, .eyebrow, .rc-date-title, .page-head .sub")) {
      if (!shown(el)) continue;
      const family = getComputedStyle(el).fontFamily;
      if (/Georgia|Times New Roman|Liberation Serif|^serif\b/.test(family)) problems.push(`${labelOf(el)} uses a serif font (${family})`);
    }
    for (const el of document.querySelectorAll(".gx-icon-btn")) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      if (r.width < 44 || r.height < 44) problems.push(`${labelOf(el)} is ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
  }
  return problems;
};


async function installMock(page: Page) {
  let signedIn = true;
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", "2099-01-01T00:00:00.000Z");
    localStorage.setItem("stayblz.auction.examples", "1");
    const mode = localStorage.getItem("audit.mode") || "in";
    localStorage.setItem("stayblz.session", mode === "out" ? "0" : "1");
  });
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return signedIn ? json({ user, passSeconds: 3600 }) : json({ user: null });
    }
    if (path === "/api/features") {
      return json({
        registryDocumentCenter: true,
        filingWizard: true,
        catalogLookup: true,
        catalogAnyHorse: true,
        aiMarkings: true,
        workoutVideos: true,
        tvAlerts: true,
        workoutHorseIndex: true,
        matingMareInventory: true,
        stallionBreedingReport: true,
      });
    }
    if (path.startsWith("/api/messages/unread")) return json({ personal: 1, requests: 0, team: 0, alerts: [] });
    if (path === "/api/workspaces") return json({ stables: [{ id: "stable-1", name: "North Barn", role: "owner" }] });
    if (path === "/api/workspaces/members") return json({ members: [] });
    if (path === "/api/workspaces/invitations") return json({ invitations: [] });
    if (path === "/api/updates") return json({ updates: [updatePost], pinned: [], hasMore: false, signedIn });
    if (path.startsWith("/api/updates/")) return json({ update: updatePost, newer: null, older: null });
    if (path === "/api/public/racing-overview") {
      return json({
        sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
        fetchedAt: "2026-12-12T00:00:00Z",
      });
    }
    if (path === "/api/community/me") {
      return json({
        person,
        settings: { headline: "Owner · North Barn", inventoryVisibility: "members", showEarnings: true, listed: true },
      });
    }
    if (path === "/api/community/feed" || path.endsWith("/posts")) return json({ posts: [feedPost], next: null });
    if (path === "/api/community/people") return json({ people: [{ ...person, me: false, id: PERSON, name: "Alex Trainer" }], page: 1, hasNext: false });
    if (path === `/api/community/people/${ME}` || path === `/api/community/people/${PERSON}`) {
      return json({ person: path.endsWith(PERSON) ? { ...person, id: PERSON, name: "Alex Trainer", me: false } : person });
    }
    if (path.includes("/horses") && path.startsWith("/api/community/people/")) return json({ horses: [horse], restricted: false });
    if (path === `/api/community/horses/${HORSE}`) return json({ horse });
    if (path === `/api/my-horses/${HORSE}/registry-documents`) return json(docs);
    if (path === `/api/my-horses/${HORSE}/documents`) return json({ documents: [] });
    if (path === `/api/my-horses/${HORSE}/markings`) return json({ status: null, markings: null, svg: null });
    if (path === `/api/my-horses/${HORSE}/filings` || path.endsWith("/filings/documents")) return json({ filings: [], documents: [] });
    if (path.includes("/catalog-pages")) return json({ pages: [], suggested: [] });
    if (path === "/api/search/catalog") {
      return json({
        q: url.searchParams.get("q") ?? "",
        results: [
          {
            id: "hip-tb",
            horseName: "Jes Golden",
            sire: "Golden Boi",
            dam: "Jess Mas",
            saleName: "Sample September Sale",
            hip: 12,
            year: 2026,
          },
        ],
        suggestions: ["Fasig-Tipton", "Keeneland"],
      });
    }
    if (path === "/api/marketplace/listings") return json({ listings: [listing], more: false });
    if (path === "/api/marketplace/limits") return json({ videoBytes: 100_000_000, videoSeconds: 180, photos: 8, videos: 3, documents: 5 });
    if (path === "/api/public/stallions" || path.startsWith("/api/public/stallions?")) {
      return json({ stallions: [stallionCard], total: 1, page: 1, more: false });
    }
    if (path === `/api/public/stallions/${STALLION}`) return json({ stallion: { ...stallionCard, registry: "The Jockey Club", registration: "P-1", pedigree: {}, highlights: ["Stakes winner."], genetics: {}, description: "A bay stallion standing at North Barn.", feeNote: "", bookingFee: null, shippingNote: "", programs: "", fertilityRate: null, fertilityNote: "" } });
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: true });
    if (path === "/api/auction/sales") {
      return json({
        sales: [{ id: SALE, name: "Sample September Sale", house: "Sample House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: 1 }],
      });
    }
    if (path.startsWith("/api/auction/sales/")) return json({ hips: [], page: 1, more: false });
    if (path === "/api/auction/hips/hip-tb") {
      return json({
        hip: {
          id: "hip-tb",
          sale: { id: SALE, name: "Sample September Sale", house: "Sample House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12" },
          hip: 12,
          horse_name: "Sample Star",
          sex: "colt",
          color: "Bay",
          foaling_date: "2025-03-18",
          sire: "Sample Sire",
          dam: "Sample Dam",
          consignor: "Sample Consignor",
          result: { status: "sold", price: 180000, currency: "USD" },
          media: [],
        },
      });
    }
    if (path === "/api/tv/status") return json({ state: "off_air", title: null, startsAt: null, live: [] });
    if (path === "/api/tv/youtube") return json({ channels: [], videos: [] });
    if (path === "/api/tv/rows") return json({ rows: [] });
    if (path === "/api/tv/alerts/mine") return json({ alerts: [] });
    if (path === "/api/messages" || path === "/api/team-messages") return json({ conversations: [conversation] });
    if (path === `/api/messages/${CHAT}` || path === `/api/team-messages/${CHAT}`) {
      return json({
        conversation,
        messages: [
          {
            id: "msg-1",
            senderId: PERSON,
            from: "Alex Trainer",
            body: "She cooled out fine.",
            sentAt: "2026-12-12T16:00:00Z",
            mine: false,
            removed: false,
            edited: false,
            reactions: [],
          },
        ],
      });
    }
    if (path === "/api/messages/folders") return json({ folders: [] });
    if (path === "/api/messages/people/friends") return json({ friends: [], incoming: [], outgoing: [] });
    if (path === "/api/messages/people/blocks") return json({ blocked: [] });
    if (path === "/api/messages/people/profile") return json({ profile: { showActive: true }, limits: {} });
    if (path.startsWith("/api/messages/scheduled")) return json({ scheduled: [] });
    if (path.startsWith("/api/horses/") && path.endsWith("/sales-history")) return json({ sales: [] });
    if (path.startsWith("/api/my-horses/") && path.endsWith("/activity")) return json({ activity: [] });
    if (path.startsWith("/api/my-horses/") && path.endsWith("/providers")) return json({ providers: [] });
    if (path.startsWith("/api/horses/") && path.endsWith("/records")) return json({ records: [] });
    if (path === "/api/provider-invites") return json({ invites: [] });
    if (path === "/api/registry-memberships") return json({ memberships: [] });
    if (path.startsWith("/api/my-racing")) return json({ follows: [], notes: [], preferences: {} });
    if (path.startsWith("/api/billing") || path.startsWith("/api/subscription")) return json({ plans: [], methods: [], invoices: [], subscription: null });
    if (request.method() !== "GET") return json({ ok: true });
    return json({
      items: [],
      horses: [],
      posts: [],
      people: [],
      listings: [],
      stallions: [],
      conversations: [],
      results: [],
      rows: [],
      ok: true,
    });
  });
  return {
    setSignedIn(next: boolean) {
      signedIn = next;
    },
  };
}

type Screen = { name: string; path: string; auth: "in" | "out"; act?: "menu" | "search" | "bell" | "catalog" | "file" };

const SCREENS: Screen[] = [
  { name: "Log in", path: "/login", auth: "out" },
  { name: "Sign up", path: "/signup", auth: "out" },
  { name: "Home", path: "/", auth: "out" },
  { name: "FAQ", path: "/faq", auth: "out" },
  { name: "Status", path: "/status", auth: "out" },
  { name: "Terms", path: "/terms", auth: "out" },
  { name: "Privacy", path: "/privacy", auth: "out" },
  { name: "Legal", path: "/legal", auth: "out" },
  { name: "Support", path: "/support", auth: "out" },
  { name: "Delete account", path: "/delete-account", auth: "out" },
  { name: "Updates", path: "/updates", auth: "out" },
  { name: "Update post", path: "/updates/faster-racecards", auth: "out" },
  { name: "Confirm email", path: "/auth/confirm", auth: "out" },
  { name: "Not me", path: "/auth/not-me", auth: "out" },
  { name: "Stallions public", path: "/stallions", auth: "out" },
  { name: "Stallion public", path: `/stallions/${STALLION}`, auth: "out" },
  { name: "Shared post", path: "/p/post-1", auth: "out" },
  { name: "Care invite", path: "/care/invite/sample-token", auth: "out" },
  { name: "Pay link", path: "/pay/sample-token", auth: "out" },
  { name: "Guest paddock", path: "/paddock/abcd-efgh", auth: "out" },
  { name: "Overview", path: "/dashboard", auth: "in" },
  { name: "Feeds", path: "/community", auth: "in" },
  { name: "Members", path: "/community?tab=members", auth: "in" },
  { name: "Horse profile", path: `/community/horses/${HORSE}`, auth: "in" },
  { name: "Find catalog", path: `/community/horses/${HORSE}`, auth: "in", act: "catalog" },
  { name: "Filing wizard", path: `/community/horses/${HORSE}`, auth: "in", act: "file" },
  { name: "Member profile", path: `/community/people/${PERSON}`, auth: "in" },
  { name: "Community post", path: "/community/posts/post-1", auth: "in" },
  { name: "Care", path: `/account/horses/${HORSE}/care`, auth: "in" },
  { name: "Care invites", path: "/care/invites", auth: "in" },
  { name: "My horses", path: "/account/horses", auth: "in" },
  { name: "Account", path: "/account", auth: "in" },
  { name: "Security", path: "/account/security", auth: "in" },
  { name: "Preferences", path: "/account/preferences", auth: "in" },
  { name: "Notification settings", path: "/account/notifications", auth: "in" },
  { name: "Marketplace", path: "/marketplace", auth: "in" },
  { name: "Auctions", path: "/auctions", auth: "in" },
  { name: "Auction sale", path: `/auctions/${SALE}`, auth: "in" },
  { name: "Catalog hip", path: "/auction/hips/hip-tb", auth: "in" },
  { name: "Catalog page", path: `/auction/catalog/${HORSE}/fixture-ft-155`, auth: "in" },
  { name: "Stayblz TV", path: "/tv", auth: "in" },
  { name: "TV replays", path: "/tv?tab=replays", auth: "in" },
  { name: "TV workouts", path: "/tv?tab=workouts", auth: "in" },
  { name: "TV sales", path: "/tv?tab=sales", auth: "in" },
  { name: "TV shows", path: "/tv?tab=shows", auth: "in" },
  { name: "Stallions", path: "/stallions", auth: "in" },
  { name: "Stallion", path: `/stallions/${STALLION}`, auth: "in" },
  { name: "Messages", path: "/messages", auth: "in" },
  { name: "Message thread", path: `/messages/${CHAT}`, auth: "in" },
  { name: "My racing", path: "/my-racing", auth: "in" },
  { name: "Paddock", path: "/paddock", auth: "in" },
  { name: "Entries and results", path: "/stayblz-data", auth: "in" },
  { name: "Billing", path: "/billing", auth: "in" },
  { name: "Billing plans", path: "/billing/plans", auth: "in" },
  { name: "Workspace", path: "/workspace", auth: "in" },
  { name: "Inventory", path: "/inventory", auth: "in" },
  { name: "Horse tracker", path: "/tracker", auth: "in" },
  { name: "Virtual Stayblz", path: "/workspace/virtual", auth: "in" },
  { name: "Team messages", path: "/team-messages", auth: "in" },
  { name: "Stables", path: "/stables", auth: "in" },
  { name: "Barn office", path: "/workspace/billing", auth: "in" },
  { name: "Entries", path: "/entries", auth: "in" },
  { name: "Results", path: "/results", auth: "in" },
  { name: "Workouts", path: "/workouts", auth: "in" },
  { name: "Stakes", path: "/stakes", auth: "in" },
  { name: "Statistics", path: "/statistics", auth: "in" },
  { name: "Speed figures", path: "/speed-figures", auth: "in" },
  { name: "Past performances", path: "/pps", auth: "in" },
  { name: "FAQ signed in", path: "/faq", auth: "in" },
  { name: "Updates signed in", path: "/updates", auth: "in" },
  { name: "Menu", path: "/dashboard", auth: "in", act: "menu" },
  { name: "Search", path: "/dashboard", auth: "in", act: "search" },
  { name: "Notifications", path: "/dashboard", auth: "in", act: "bell" },
];

test("screens stay inside the viewport and controls stay tappable", async ({ page }) => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  const mock = await installMock(page);
  const findings: Finding[] = [];

  let auth: "in" | "out" | null = null;
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width <= 768 ? (width === 390 ? 844 : 1024) : 900 });
    for (const screen of SCREENS) {
      if (screen.act === "menu" && width > 900) continue;
      if (screen.act === "search" && width > 900) continue;
      if (auth !== screen.auth) {
        auth = screen.auth;
        mock.setSignedIn(auth === "in");
        await page.goto("/login", { waitUntil: "commit" });
        await page.evaluate((mode) => localStorage.setItem("audit.mode", mode), auth);
      }
      const pending = new Set<Request>();
      const interesting = (request: Request) => !request.url().includes("/api/messages/unread");
      const onRequest = (request: Request) => {
        if (interesting(request)) pending.add(request);
      };
      const onDone = (request: Request) => pending.delete(request);
      page.on("request", onRequest);
      page.on("requestfinished", onDone);
      page.on("requestfailed", onDone);
      await page.goto(screen.path, { waitUntil: "domcontentloaded" });
      await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important}" });
      await page.locator("h1, h2, [role='dialog'], [role='alert'], .rc-empty").first().waitFor({ timeout: 8000 }).catch(() => undefined);
      await expect.poll(() => pending.size, { timeout: 8000 }).toBe(0).catch(() => undefined);
      page.off("request", onRequest);
      page.off("requestfinished", onDone);
      page.off("requestfailed", onDone);
      if (screen.act === "menu") {
        await page.getByRole("button", { name: "Menu" }).click().catch(() => undefined);
        await page.locator(".gx-drawer").waitFor({ timeout: 4000 }).catch(() => undefined);
      } else if (screen.act === "search") {
        await page.getByRole("button", { name: "Open search" }).click().catch(() => undefined);
      } else if (screen.act === "bell") {
        await page.getByRole("button", { name: /Notifications/ }).click().catch(() => undefined);
        await page.getByRole("dialog", { name: "Notifications" }).waitFor({ timeout: 4000 }).catch(() => undefined);
      } else if (screen.act === "catalog") {
        const find = page.getByRole("button", { name: "Find catalog page" });
        await find.waitFor({ timeout: 8000 }).catch(() => undefined);
        if (await find.count()) await find.click();
        await page.locator(".sc-find-sheet").waitFor({ timeout: 4000 }).catch(() => undefined);
      } else if (screen.act === "file") {
        const file = page.getByRole("button", { name: /File next/ });
        await file.waitFor({ timeout: 8000 }).catch(() => undefined);
        if (await file.count()) await file.click();
        await page.locator(".fw-wizard, .modal, [role='dialog']").first().waitFor({ timeout: 4000 }).catch(() => undefined);
      }

      const note = (where: string, details: string[]) => {
        for (const detail of details) findings.push({ screen: screen.name, path: screen.path, width, where, kind: "overlap", detail });
      };
      note("top", await page.evaluate(MEASURE, "start"));
      // Some pages (a horse's profile) scroll inside the app, not the window: go to the end of both.
      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        for (const el of document.querySelectorAll<HTMLElement>(".gx-main, .gx-main *"))
          if (el.clientHeight > innerHeight / 2 && el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
      });
      note("bottom", await page.evaluate(MEASURE, "end"));
      await page.keyboard.press("Escape").catch(() => undefined);
    }
  }

  writeFileSync(`${OUT}/report.json`, JSON.stringify(findings, null, 2));
  const summary = findings.slice(0, 40).map((item) => `${item.width} ${item.screen} (${item.where}): ${item.detail}`);
  expect(summary, summary.join("\n")).toEqual([]);
});
