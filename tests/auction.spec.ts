import { test, expect, type Page } from "@playwright/test";

const HORSE = "h0000001-0000-4000-8000-0000000000aa";
const STALLION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false },
};

const tbHip = {
  id: "hip-tb",
  sale: { id: "sale-tb", name: "Sample September Sale", house: "Sample Thoroughbred House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12" },
  hip: 12,
  horse_name: "Sample Star",
  registration_number: "S-TB-12",
  sex: "colt",
  color: "Bay",
  foaling_date: "2025-03-18",
  sire: "Sample Sire",
  dam: "Sample Dam",
  damsire: "Sample Damsire",
  sire_sire: "Sample Grandsire",
  sire_dam: "Sample Granddam",
  dam_dam: "Sample Second Dam",
  state_bred: "Kentucky",
  consignor: "Sample Consignor",
  barn: "4",
  sire_summary: "Sample Sire is a made-up stallion for this test.",
  dam_produce: [{ year: "2023", name: "Sample Sister", sex: "filly", sire: "Sample Sire", record: "Unraced" }],
  family_black_type: ["Sample family note, written for the test."],
  result: { status: "sold", price: 180000, currency: "USD", buyer: "Sample Buyer" },
  media: [{ type: "walk_video", url: "https://vimeo.com/sample-walk", host: "vimeo", credit: "Sample Films" }],
  source_url: "https://example.test/tb/12",
};

const qhHip = {
  id: "hip-qh",
  sale: { id: "sale-qh", name: "Sample Western Sale", house: "Sample Quarter Horse House", breed: "quarter_horse", year: 2026, start_date: "2026-08-01" },
  hip: 3,
  horse_name: "",
  sex: "mare",
  color: "Sorrel",
  foaling_date: "2018-04-02",
  sire: "Sample Dash",
  dam: "Sample Melody",
  damsire: "Sample Dutch",
  state_bred: "Oklahoma",
  consignor: "Sample Ranch",
  barn: "A",
  in_foal_to: "Sample Cover",
  cover_date: "2026-02-11",
  result: { status: "rna" },
  media: [{ type: "photo", url: "https://example.test/qh-photo", host: "example.test", credit: "Sample Ranch" }],
  source_url: "https://example.test/qh/3",
};

const sales = [
  { id: "sale-tb", name: "Sample September Sale", house: "Sample Thoroughbred House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: 1 },
  { id: "sale-qh", name: "Sample Western Sale", house: "Sample Quarter Horse House", breed: "quarter_horse", year: 2026, start_date: "2026-08-01", hip_count: 1 },
];

const history = [
  { id: "old", sale: { ...sales[0], name: "Sample July Sale", year: 2024 }, sale_date: "2024-07-02", hip: 4, status: "rna", hip_id: "hip-tb-old" },
  { id: "qh", sale: sales[1], sale_date: "2025-08-02", hip: 9, status: "out", hip_id: "hip-qh" },
  { id: "new", sale: sales[0], sale_date: "2026-09-14", hip: 12, status: "sold", price: 180000, currency: "USD", buyer: "Sample Buyer", hip_id: "hip-tb" },
];

function stallion() {
  return {
    id: STALLION,
    name: "Sample Stallion",
    breed: "thoroughbred",
    foaled: 2016,
    color: "Bay",
    heightIn: 64,
    country: "US",
    sire: "Sample Sire",
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    farm: "Sample Farm",
    location: "Lexington",
    region: "US-KY",
    seasonYear: 2026,
    fee: 5000,
    feeCurrency: "USD",
    feeTerms: "live_foal",
    availability: "open",
    methods: ["live_cover"],
    firstSeason: 2021,
    ownerName: "Sample Owner",
    raceRecord: { starts: 1, wins: 1, places: 0, shows: 0, earnings: 1000, currency: "USD" },
    featured: false,
    saves: 0,
    saved: false,
    mine: false,
    status: "published",
    cover: null,
    photoCount: 0,
    videoCount: 0,
    publishedAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    registry: "",
    registration: "",
    pedigree: { s: "Sample Sire", d: "Sample Dam" },
    highlights: [],
    genetics: {},
    description: "",
    inquiriesOpen: false,
    media: [],
    documents: [],
    offspring: { named: 0, runners: 0, winners: 0, stakesWinners: 0, gradedWinners: 0, starts: 0, wins: 0, places: 0, shows: 0, earnings: [], surfaces: [], top: [], crosses: [] },
    videoUrls: [],
    listedBy: "owner",
  };
}

async function mockApp(page: Page, role: "member" | "admin" | "superadmin", mode: "live" | "empty" | "examples") {
  const user = { ...member, role, platformRole: role };
  const posts: { path: string; body: unknown }[] = [];
  await page.addInitScript((examples) => {
    localStorage.setItem("stayblz.theme", "light");
    if (examples) localStorage.setItem("stayblz.auction.examples", "1");
  }, mode === "examples");
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/public/racing/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: { id: HORSE, name: "Alpha Fixture", country: "US", foaled: 2022, sex: "colt", color: "bay", sire: "Fixture Sire", dam: "Fixture Dam", damSire: "Fixture Damsire", breeder: "", breed: "thoroughbred" },
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earnings: 0, currency: "USD" },
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === `/api/public/stallions/${STALLION}`) return route.fulfill({ json: { stallion: stallion() } });
    if (path === `/api/horses/${HORSE}/sales-history` || path === `/api/stallions/${STALLION}/sales-history`) {
      if (mode === "live") return route.fulfill({ json: { sales: history } });
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    }
    if (path === "/api/auction/sales" && request.method() === "GET") {
      if (mode === "live") return route.fulfill({ json: { sales } });
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    }
    const hips = path.match(/^\/api\/auction\/sales\/([^/]+)\/hips$/);
    if (hips) {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const sex = (url.searchParams.get("sex") ?? "").toLowerCase();
      const pageNo = Number(url.searchParams.get("page") ?? "1");
      const rows = hips[1] === "sale-tb" ? [{ id: "hip-tb", hip: 12, horse_name: "Sample Star", sex: "colt", color: "Bay", foaling_year: 2025, sire: "Sample Sire", dam: "Sample Dam", damsire: "Sample Damsire", consignor: "Sample Consignor", session: "1", catalog_url: "https://example.test/sample-star.pdf", status: "sold", price: 180000, currency: "USD", buyer: "Sample Buyer" }] : [{ id: "hip-qh", hip: 3, horse_name: "", sex: "mare", color: "Sorrel", foaling_year: 2024, sire: "Sample Dash", dam: "Sample Melody", status: "rna" }];
      const filtered = rows.filter((row) => (!q || `${row.horse_name} ${row.sire} ${row.hip}`.toLowerCase().includes(q)) && (!sex || row.sex.toLowerCase() === sex));
      if (mode !== "live") return route.fulfill({ status: 404, json: { error: "Not found" } });
      return route.fulfill({ json: { hips: pageNo > 1 ? [] : filtered, page: pageNo, pages: 1, more: false } });
    }
    if (path === "/api/auction/hips/hip-tb/catalog-page.pdf") {
      return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.1\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n4 0 obj<< /Length 28 >>stream\nBT /F1 18 Tf 40 320 Td (Hip 12) Tj ET\nendstream\nendobj\n5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000234 00000 n \n0000000312 00000 n \ntrailer<< /Size 6 /Root 1 0 R >>\nstartxref\n385\n%%EOF\n") });
    }
    if (path === "/api/auction/hips/hip-tb") return route.fulfill({ json: { hip: tbHip } });
    if (path === "/api/auction/hips/hip-qh") return route.fulfill({ json: { hip: qhHip } });
    if (path.startsWith("/api/auction/hips/")) return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/admin/auction/matches" && request.method() === "GET") {
      if (mode !== "live") return route.fulfill({ status: 404, json: { error: "Not found" } });
      return route.fulfill({
        json: {
          matches: [
            { id: "m1", score: 0.91, status: "pending", hip_id: "hip-tb", hip_number: 12, horse_name: "Sample Star", sale_name: "Sample September Sale", house: "Sample Thoroughbred House", breed: "thoroughbred", candidate_name: "Alpha Fixture", racing_horse_id: HORSE, registration_number: "S-TB-12", reason: "Name and year agree." },
          ],
        },
      });
    }
    const decision = path.match(/^\/api\/admin\/auction\/matches\/([^/]+)\/(confirm|reject)$/);
    if (decision && request.method() === "POST") {
      posts.push({ path, body: request.postDataJSON() });
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/admin/auction/ingest" && request.method() === "POST") {
      posts.push({ path, body: request.postDataJSON() });
      return route.fulfill({ json: { message: "Sale queued." } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return posts;
}

test("the catalog page shows a Thoroughbred hip without embedding media", async ({ page }) => {
  await mockApp(page, "member", "live");
  await page.goto("/auction/hips/hip-tb");
  await expect(page.getByRole("heading", { name: "Sample Star", level: 1 })).toBeVisible();
  await expect(page.getByText("Stayblz Catalog Page")).toBeVisible();
  await expect(page.getByText("Hip").first()).toBeVisible();
  await expect(page.getByText("12", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Sample September Sale")).toBeVisible();
  await expect(page.getByText("Sample Consignor")).toBeVisible();
  await expect(page.getByText("Barn", { exact: true })).toBeVisible();
  await expect(page.getByText("Thoroughbred", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Sample Sire", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Sample Damsire")).toBeVisible();
  await expect(page.getByText("Sample Sire is a made-up stallion for this test.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Sample Sister" })).toBeVisible();
  await expect(page.getByText("Sample family note, written for the test.")).toBeVisible();
  await expect(page.getByText("Sold $180,000 to Sample Buyer")).toBeVisible();
  const video = page.getByRole("link", { name: "Watch walk video on Vimeo" });
  await expect(video).toHaveAttribute("href", "https://vimeo.com/sample-walk");
  await expect(video).toHaveAttribute("rel", "noreferrer");
  await expect(page.locator(".auc-page img, .auc-page iframe, .auc-page video")).toHaveCount(0);
  await expect(page.getByText("Facts compiled from public auction records.")).toBeVisible();
  await expect(page.getByRole("link", { name: "View original on Sample Thoroughbred House" })).toHaveAttribute("href", "https://example.test/tb/12");
  await expect(page.getByRole("heading", { name: "In foal" })).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-catalog-tb.png", fullPage: true });
});

test("a Quarter Horse mare catalog page stays visually separate and shows in foal", async ({ page }) => {
  await mockApp(page, "member", "live");
  await page.goto("/auction/hips/hip-qh");
  await expect(page.getByRole("heading", { name: "Unnamed", level: 1 })).toBeVisible();
  const badge = page.locator(".auc-breed-qh");
  await expect(badge).toHaveText("Quarter Horse");
  await expect(page.locator(".auc-breed-tb")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "In foal" })).toBeVisible();
  await expect(page.getByText("Sample Cover")).toBeVisible();
  await expect(page.getByText("Feb 11, 2026")).toBeVisible();
  await expect(page.getByText("RNA", { exact: true })).toBeVisible();
  const photo = page.getByRole("link", { name: "View photo on example.test" });
  await expect(photo).toBeVisible();
  await expect(page.locator(".auc-page img")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-catalog-qh.png", fullPage: true });
});

test("auction history is newest first on horse and stallion pages, and hidden when empty", async ({ page }) => {
  await mockApp(page, "member", "live");
  await page.goto(`/racing/horses/${HORSE}`);
  const history = page.getByRole("region", { name: "Auction history" });
  await expect(history).toBeVisible();
  const rows = history.getByRole("row");
  await expect(rows.nth(1)).toContainText("2026");
  await expect(rows.nth(2)).toContainText("2024");
  await expect(history.getByText("Quarter Horse")).toHaveCount(0);
  await expect(history.getByText("Sample Western Sale")).toHaveCount(0);
  await history.getByRole("link", { name: "Sample September Sale, Sample Thoroughbred House, hip 12" }).click();
  await expect(page).toHaveURL("/auction/hips/hip-tb");

  await page.goto(`/stallions/${STALLION}`);
  await expect(page.getByRole("region", { name: "Auction history" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sample September Sale, Sample Thoroughbred House, hip 12" })).toBeVisible();

  await mockApp(page, "member", "empty");
  await page.goto(`/racing/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Alpha Fixture", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Auction history" })).toHaveCount(0);
});

test("auctions keep Thoroughbred and Quarter Horse sales apart and search hips", async ({ page }) => {
  await mockApp(page, "member", "live");
  await page.goto("/auctions");
  await expect(page.getByRole("heading", { name: "Auctions", level: 1 })).toBeVisible();
  await expect(page.getByRole("tab", { name: "All", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Build Sale-Day Shortlist/ })).toHaveCount(0);
  await expect(page.getByText("My Workbooks")).toHaveCount(0);
  await page.locator(".auc-sale").first().screenshot({ path: "/opt/cursor/artifacts/auction-sale-card.png" });
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-browse.png", fullPage: true });
  await expect(page.getByRole("link", { name: "Sample September Sale" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sample Western Sale" })).toBeVisible();
  await page.getByRole("tab", { name: /Quarter Horse/ }).click();
  await expect(page).toHaveURL(/breed=quarter_horse/);
  await expect(page.getByRole("link", { name: "Sample Western Sale" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sample September Sale" })).toHaveCount(0);
  await page.getByRole("link", { name: "Sample Western Sale" }).click();
  await expect(page.getByRole("heading", { name: "Sample Western Sale", level: 1 })).toBeVisible();
  await expect(page.locator(".lc-hip-main strong")).toHaveText("2024 Sorrel mare");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("dialog", { name: "Filter catalog" }).getByRole("button", { name: "Mare", exact: true }).click();
  await page.getByRole("button", { name: "Show 1 hip" }).click();
  await expect(page.getByRole("button", { name: "Sex: Mare ×" })).toBeVisible();
  await expect(page.locator(".lc-hip-main strong")).toHaveText("2024 Sorrel mare");
  await page.goto("/auctions/sale-tb");
  await page.getByLabel("Search hips").fill("nobody");
  await expect(page.getByText("No hips match that search.")).toBeVisible();
  await page.getByLabel("Search hips").fill("Star");
  const star = page.getByRole("button", { name: "Sample Star" });
  await expect(star).toBeVisible();
  await star.click();
  const hip = page.getByRole("dialog");
  await expect(hip).toBeVisible();
  await expect(hip.getByRole("heading", { name: "Sample Star" })).toBeVisible();
  await expect(hip.getByRole("link", { name: "Open original PDF" })).toBeVisible();
  await expect(hip.locator("iframe")).toHaveCount(0);
  await expect(hip.locator(".lc-pdf-canvas canvas")).toBeVisible();
  await hip.getByRole("button", { name: "Close", exact: true }).click();
});

test("sidebar opens auctions and the catalog prints without the print button", async ({ page }) => {
  await mockApp(page, "member", "live");
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Auctions & Catalogs", exact: true }).first().click();
  await expect(page).toHaveURL(/\/auctions/);
  await page.goto("/auction/hips/hip-tb");
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ media: "screen" });
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-catalog-mobile.png", fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});

test("superadmin reviews matches and sends one breed; other roles do not get the queue", async ({ page }) => {
  const posts = await mockApp(page, "superadmin", "live");
  await page.goto("/administration");
  await page.getByRole("link", { name: "Open auction tools" }).click();
  await expect(page.getByRole("heading", { name: "Auction tools", level: 1 })).toBeVisible();
  await expect(page.getByText("Score 91%")).toBeVisible();
  await page.locator(".auc-match").screenshot({ path: "/opt/cursor/artifacts/auction-admin-queue.png" });
  await page.locator(".auc-ingest").screenshot({ path: "/opt/cursor/artifacts/auction-admin-ingest.png" });
  await expect(page.getByRole("link", { name: "Alpha Fixture" })).toHaveAttribute("href", `/racing/horses/${HORSE}`);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect.poll(() => posts.some((post) => post.path.endsWith("/confirm"))).toBe(true);
  await expect(page.getByText("Match confirmed.")).toBeVisible();
  await expect(page.getByText("No matches are waiting.")).toBeVisible();

  await page.getByLabel("Sale company").fill("Sample House");
  await page.getByLabel("Breed").selectOption("quarter_horse");
  await page.getByLabel("Sale name").fill("Sample August Sale");
  await page.getByLabel("Year").fill("2026");
  await page.getByLabel("Source link").fill("https://example.test/sale");
  await page.getByRole("button", { name: "Send sale" }).click();
  await expect(page.getByText("Sale queued.")).toBeVisible();
  const sent = posts.find((post) => post.path.endsWith("/ingest"));
  expect(sent?.body).toMatchObject({ house: "Sample House", breed: "quarter_horse", name: "Sample August Sale", year: 2026, source_url: "https://example.test/sale" });

  await mockApp(page, "member", "live");
  await page.goto("/admin/auction");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();

  await mockApp(page, "admin", "live");
  await page.goto("/admin/auction");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("an empty auction service shows labeled samples when the preview flag is on", async ({ page }) => {
  await mockApp(page, "superadmin", "examples");
  await page.goto("/auctions");
  await expect(page.getByText(/Example sales/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Example September Yearling Sale" })).toBeVisible();
  await page.getByRole("tab", { name: /Quarter Horse/ }).click();
  await expect(page.getByRole("link", { name: "Example Western Yearling Sale" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Example September Yearling Sale" })).toHaveCount(0);

  await page.goto("/auction/hips/example-tb-hip");
  await expect(page.getByRole("heading", { name: "Example Star", level: 1 })).toBeVisible();
  await expect(page.getByText(/Example catalog page/)).toBeVisible();
  await expect(page.locator(".auc-page img, .auc-page iframe, .auc-page video")).toHaveCount(0);

  await page.goto("/auction/hips/example-qh-hip");
  await expect(page.getByRole("heading", { name: "Unnamed", level: 1 })).toBeVisible();
  await expect(page.locator(".auc-breed-qh")).toHaveText("Quarter Horse");
  await expect(page.locator(".auc-breed-tb")).toHaveCount(0);

  await page.goto(`/racing/horses/${HORSE}`);
  await expect(page.getByText(/Example auction history/)).toBeVisible();
  const sampleHistory = page.getByRole("region", { name: "Auction history" });
  await expect(sampleHistory.getByRole("link", { name: "Example September Yearling Sale, Example Thoroughbred House, hip 214" })).toBeVisible();
  await expect(sampleHistory.getByText("Quarter Horse")).toHaveCount(0);
  await expect(sampleHistory.getByText("Example Western Yearling Sale")).toHaveCount(0);

  await page.goto("/admin/auction");
  await expect(page.getByText(/Example queue/)).toBeVisible();
  await page.getByRole("button", { name: "Reject" }).first().click();
  await expect(page.getByText(/Nothing was saved/)).toBeVisible();
});
