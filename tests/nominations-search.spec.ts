import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const shots = ["/opt/cursor/artifacts", "/cursor/stores/self/nominations-search"];

const member = {
  id: USER,
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

const searchRaces = [
  {
    id: "race-ca",
    name: "Preview Cup",
    year: 2027,
    grade: "G1",
    state: "CA",
    track: { id: "track-example", name: "Example Downs", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: "2027-02-01", amountCents: 25000 },
  },
  {
    id: "race-ok",
    name: "Practice Futurity",
    year: 2027,
    grade: "",
    state: "OK",
    track: { id: "track-demo", name: "Demo Park", slug: "remington-park", state: "OK" },
    nextDeadline: { id: "d2", kind: "original_nomination", label: "Original nomination", dueOn: "2027-03-01", amountCents: 15000 },
  },
];

const filters = {
  states: [
    { state: "CA", name: "California", count: 1 },
    { state: "OK", name: "Oklahoma", count: 1 },
    { state: "TX", name: "Texas", count: 3 },
    { state: "LA", name: "Louisiana", count: 2 },
    { state: "NM", name: "New Mexico", count: 2 },
    { state: "KY", name: "Kentucky", count: 4 },
    { state: "FL", name: "Florida", count: 2 },
    { state: "AZ", name: "Arizona", count: 1 },
  ],
  tracks: [
    { id: "track-example", slug: "los-alamitos", name: "Example Downs", state: "CA", count: 1 },
    { id: "track-demo", slug: "remington-park", name: "Demo Park", state: "OK", count: 1 },
  ],
  unmapped: [],
  unsetBreed: 2,
};

type BulkBody = { scope?: string; dryRun?: boolean; raceIds?: string[] };

async function install(page: Page, options: { bulk?: boolean; role?: string; posts?: BulkBody[] }) {
  const role = options.role ?? "member";
  const user = { ...member, role, platformRole: role };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({
        nominationsCalendar: true,
        nominationsBulkVerify: options.bulk === true,
        ownershipStates: false,
        workoutVideos: false,
        registryDocumentCenter: false,
        registryFilings: false,
        filingWizard: false,
        breedConfirmation: false,
        transfers: false,
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: false });
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/filters") return json(filters);
    if (path === "/api/nominations/races") {
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const state = (url.searchParams.get("state") ?? "").trim().toUpperCase();
      const track = (url.searchParams.get("track") ?? "").trim();
      const races = searchRaces.filter((race) => {
        const blob = `${race.name} ${race.track.name} ${race.track.slug} ${race.state}`.toLowerCase();
        if (q && !blob.includes(q) && q !== "california") return false;
        if (q === "california" && race.state !== "CA") return false;
        if (state && race.state !== state) return false;
        if (track && race.track.slug !== track && race.track.id !== track) return false;
        return true;
      });
      return json({ total: races.length, limit: 50, offset: 0, races, items: [] });
    }
    if (path === "/api/admin/nominations/drafts") {
      return json({
        ready: 1,
        attention: 1,
        counts: { races: 1, deadlines: 1, documents: 1 },
        ineligible: [{ kind: "race", id: "race-bad", raceId: "race-bad", name: "No Paper", reasons: ["missing PDF"] }],
        unmapped: [],
      });
    }
    if (path === "/api/admin/nominations/races") {
      return json({
        races: [
          { id: "race-ready", name: "Ready Futurity", year: 2026, grade: "", trackId: "track-example", status: "draft", formUrl: "https://example.com/forms/ready.pdf" },
          { id: "race-bad", name: "No Paper", year: 2026, grade: "", trackId: "track-example", status: "draft", formUrl: "" },
          { id: "race-lead", name: "Unchecked Lead", year: 2027, grade: "", trackId: "track-example", status: "draft", formUrl: "https://example.com/lead.pdf", seedOnly: true },
        ],
      });
    }
    if (path === "/api/admin/nominations/deadlines") {
      return json({
        deadlines: [
          {
            id: "d-ready",
            raceId: "race-ready",
            label: "Ready payment",
            kind: "original_nomination",
            dueOn: "2026-06-01",
            amountCents: 50000,
            status: "draft",
            verification: "unverified",
            formUrl: "https://example.com/forms/ready.pdf",
          },
        ],
      });
    }
    if (path === "/api/admin/nominations/tracks") {
      return json({ tracks: [{ id: "track-example", name: "Example Downs", slug: "los-alamitos", state: "CA" }] });
    }
    if (path === "/api/admin/nominations/verify-bulk" && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as BulkBody;
      options.posts?.push(body);
      if (body.dryRun) {
        return json({
          dryRun: true,
          batchId: null,
          counts: { races: 1, deadlines: 1, documents: 1 },
          alreadyVerified: { races: 0, deadlines: 0, documents: 0 },
          ineligible: [{ kind: "race", id: "race-bad", raceId: "race-bad", name: "No Paper", reasons: ["missing PDF"] }],
        });
      }
      return json({
        dryRun: false,
        batchId: "batch-1",
        counts: { races: 1, deadlines: 1, documents: 1 },
        alreadyVerified: { races: 0, deadlines: 0, documents: 0 },
        ineligible: [{ kind: "race", id: "race-bad", raceId: "race-bad", name: "No Paper", reasons: ["missing PDF"] }],
      });
    }
    if (path === "/api/admin/nominations/unverify-bulk" && route.request().method() === "POST") {
      return json({
        dryRun: false,
        batchId: "batch-1",
        alreadyUndone: false,
        counts: { races: 1, deadlines: 1, documents: 1 },
      });
    }
    return json({});
  });
}

async function shot(page: Page, name: string, selector: string) {
  for (const dir of shots) mkdirSync(dir, { recursive: true });
  const target = page.locator(selector);
  await expect(target).toBeVisible();
  for (const dir of shots) await target.screenshot({ path: `${dir}/${name}.png` });
}

async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
}

test("verify all stays hidden until the bulk flag is on", async ({ page }) => {
  await ready(page);
  await install(page, { role: "admin", bulk: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/nominations");
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review drafts" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Verify all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Verify \d+ eligible/ })).toHaveCount(0);
});

test("draft review previews drafts, is review only, and never sends a real bulk verify or undo", async ({ page }) => {
  await ready(page);
  const posts: BulkBody[] = [];
  const undos: unknown[] = [];
  await install(page, { role: "admin", bulk: true, posts });
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/admin/nominations/unverify-bulk") undos.push(request.postDataJSON());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/nominations");
  const panel = page.locator(".nom-verify-all");
  await expect(panel.getByRole("heading", { name: "Review drafts" })).toBeVisible();
  await expect(panel.getByText(/A review list only\. Nothing here verifies or publishes\./)).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Ready to check" })).toBeVisible();
  await expect(page.getByText("Breed not set (2)")).toBeVisible();
  await expect(panel.getByText("1 ready to check · 1 needs attention · 1 form")).toBeVisible();
  await expect(panel.getByText(/Passing is not verification, and they stay drafts\./)).toBeVisible();
  await expect(panel.getByText("Ready Futurity")).toBeVisible();
  await expect(panel.getByText("Unchecked Lead")).toHaveCount(0);
  await expect(panel.getByText("Example Downs")).toBeVisible();
  await expect(panel.getByText(/Jun 1, 2026/)).toBeVisible();
  await expect(panel.getByText(/Original nomination/)).toBeVisible();
  await expect(panel.getByText("$500.00")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Official PDF" })).toHaveAttribute("href", "https://example.com/forms/ready.pdf");
  await expect(panel.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await expect(panel.getByText("No Paper")).toBeVisible();
  await expect(panel.getByText("missing PDF")).toBeVisible();
  await expect(page.locator(".nom select, .nom input[type='checkbox'], .nom input[type='date']")).toHaveCount(0);

  // Nothing in the panel can verify, publish, or undo.
  await expect(panel.getByRole("button", { name: /Verify|Publish|Undo/ })).toHaveCount(0);
  await expect(panel.getByText(/Members can see them|would publish/)).toHaveCount(0);
  const checkPaint = await panel.getByRole("button", { name: "Check again" }).evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(checkPaint).toContain("linear-gradient");
  const aligned = await panel.evaluate((root) => {
    const heading = [...root.querySelectorAll("h3")].find((node) => node.textContent?.includes("Ready to check"));
    const title = [...root.querySelectorAll(".nom-horse")].find((node) => node.textContent?.includes("Ready Futurity"));
    if (!heading || !title) return null;
    const inset = Number.parseFloat(getComputedStyle(heading).paddingLeft) || 0;
    return Math.abs(heading.getBoundingClientRect().left + inset - title.getBoundingClientRect().left);
  });
  expect(aligned).not.toBeNull();
  expect(aligned ?? 99).toBeLessThanOrEqual(2);
  await shot(page, "nominations-verify-all-dry-run-390", ".nom-verify-all");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-verify-all-dry-run-1440", ".nom-verify-all");

  // Check again repeats the dry run only.
  const dryBefore = posts.length;
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByRole("button", { name: "Check again" }).click();
  await expect.poll(() => posts.length).toBeGreaterThan(dryBefore);
  await expect(panel.getByText("Ready Futurity")).toBeVisible();
  expect(posts.length).toBeGreaterThan(0);
  expect(posts.every((body) => body.dryRun === true)).toBe(true);
  expect(posts.every((body) => body.scope === "all_drafts")).toBe(true);
  expect(undos).toHaveLength(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("draft review shows the server's reason when the check fails, and retries", async ({ page }) => {
  await ready(page);
  await install(page, { role: "admin", bulk: true });
  let fail = true;
  await page.route("**/api/admin/nominations/drafts", async (route) => {
    if (fail) {
      return route.fulfill({ status: 409, json: { error: "The draft list changed. Check again.", code: "conflict" } });
    }
    return route.fallback();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/nominations");
  const panel = page.locator(".nom-verify-all");
  await expect(panel.getByText("The draft list changed. Check again.", { exact: false })).toBeVisible();
  fail = false;
  await panel.getByRole("button", { name: "Check again" }).click();
  await expect(panel.getByText("Ready Futurity")).toBeVisible();
  await expect(panel.getByText("The draft list changed. Check again.", { exact: false })).toHaveCount(0);
});

test("members search by state and text, and the empty state offers a clear", async ({ page }) => {
  await ready(page);
  await install(page, {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  const search = page.locator(".nom-search");
  await expect(search.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  await expect(page.locator(".nom select, .nom input[type='checkbox'], .nom input[type='date']")).toHaveCount(0);
  const chips = search.locator(".nom-chips");
  const chipScroll = await chips.evaluate((el) => ({
    overflows: el.scrollWidth > el.clientWidth + 1,
    overflowX: getComputedStyle(el).overflowX,
  }));
  expect(chipScroll.overflows).toBe(false);
  const searchOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(searchOverflow).toBeLessThanOrEqual(1);
  await search.getByRole("button", { name: "California · 1" }).click();
  await expect(page).toHaveURL(/state=CA/);
  await expect(search.getByRole("link", { name: "Preview Cup" })).toBeVisible();
  await expect(search.getByRole("link", { name: "Practice Futurity" })).toHaveCount(0);
  await expect(search.getByText("1 race")).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await shot(page, "nominations-search-state-390", ".nom-search");

  await page.setViewportSize({ width: 768, height: 1024 });
  await search.getByRole("button", { name: "All states" }).click();
  await search.getByLabel("Race, track, or state").fill("Preview");
  await expect(page).toHaveURL(/q=Preview/);
  await expect(search.getByRole("link", { name: "Preview Cup" })).toBeVisible();
  await expect(search.getByRole("link", { name: "Practice Futurity" })).toHaveCount(0);
  await shot(page, "nominations-search-768", ".nom-search");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?q=zzzz-not-a-race");
  await expect(search.getByRole("heading", { name: "No Quarter Horse stakes match this search" })).toBeVisible();
  await expect(search.getByText(/Clear the filters/)).toBeVisible();
  const clearPaint = await search.getByRole("button", { name: "Clear filters" }).evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(clearPaint).toContain("linear-gradient");
  await expect(page.getByText("No results")).toHaveCount(0);
  await shot(page, "nominations-search-empty-390", ".nom-search");
  await search.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(search.getByRole("heading", { name: "No Quarter Horse stakes match this search" })).toHaveCount(0);

  const small = await page.locator(".nom-search button, .nom-search a.nom-link").evaluateAll((elements) =>
    elements
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.height < 44;
      })
      .map((element) => (element.textContent ?? "").trim().slice(0, 40)),
  );
  expect(small).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("reminder prefs load once, and copies wait until a row opens", async ({ page }) => {
  await ready(page);
  const hits = { prefs: 0, copies: new Set<string>(), extras: new Set<string>() };
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const soon = new Date(Date.UTC(read("year"), read("month") - 1, read("day") + 1)).toISOString().slice(0, 10);
  const rows = ["Preview Yearling", "Sample Foal", "Demo Weanling"].map((name, index) => ({
    horseId: `horse-${index}`,
    horseName: name,
    raceId: `race-${index}`,
    raceName: "Preview Cup",
    deadlineId: `deadline-${index}`,
    label: "Sustaining payment",
    dueOn: soon,
    amountCents: 20000,
    payeeName: "Example Association",
    paymentUrl: "https://example.com/pay/preview-cup",
    paymentUrlVerified: true,
    paymentStatus: "unpaid",
  }));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") {
      return json({ user: { ...member, role: "member", platformRole: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationsBulkVerify: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/nominations/my-schedule") return json({ items: rows });
    if (path === "/api/nominations/filters") return json(filters);
    if (path === "/api/nominations/reminders" && route.request().method() === "GET") {
      hits.prefs += 1;
      return json({ enabled: true, daysBefore: [14, 7, 1], remindTrainers: false });
    }
    if (/\/api\/nominations\/horses\/[^/]+\/nominations\/[^/]+\/documents$/.test(path)) {
      hits.copies.add(path);
      return json({ documents: [] });
    }
    if (/\/api\/nominations\/horses\/[^/]+\/deadlines\/[^/]+\/reminders$/.test(path)) {
      hits.extras.add(path);
      return json({ reminders: [] });
    }
    return json({});
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByText("Preview Yearling")).toBeVisible();
  await expect(page.getByText("Sample Foal")).toBeVisible();
  await expect(page.getByText("Demo Weanling")).toBeVisible();
  await expect.poll(() => hits.prefs).toBe(0);
  expect(hits.copies.size).toBe(0);
  expect(hits.extras.size).toBe(0);
  await page.getByRole("tab", { name: "Reminders" }).click();
  await expect.poll(() => hits.prefs).toBe(1);
  await page.getByRole("tab", { name: "My nominations" }).click();
  await page.locator(".nom-horse-card", { hasText: "Preview Yearling" }).getByRole("button", { name: "Copies and reminders" }).click();
  await expect(page.getByText("Your copies").first()).toBeVisible();
  await expect.poll(() => hits.copies.size).toBe(1);
  await expect.poll(() => hits.extras.size).toBe(1);
  expect([...hits.copies][0]).toContain("horse-0");
  expect([...hits.extras][0]).toContain("deadline-0");
  expect(hits.prefs).toBe(1);
});

test("admin publishes and takes races offline, verifies deadlines, reads the change log, and undoes one exact batch", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await install(page, { role: "admin", bulk: true });
  const BATCH = "12345678-1234-4234-8234-123456789abc";
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  let publishTries = 0;
  let raceStatus = "draft";
  let liveBreed = "";
  let batchUndone = false;
  await page.route("**/api/admin/nominations/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (request.method() === "POST") calls.push({ path, body: (request.postDataJSON() ?? {}) as Record<string, unknown> });
    if (path === "/api/admin/nominations/races" && request.method() === "GET") {
      return json({
        races: [
          { id: "race-draft", name: "Draft Futurity", year: 2027, grade: "", trackId: "track-example", status: raceStatus, formUrl: "https://example.com/forms/draft.pdf", sourceUrl: "", sourceLabel: "", lastVerifiedOn: null, seedOnly: false },
          { id: "race-live", name: "Live Derby", year: 2027, grade: "G1", trackId: "track-example", status: "published", formUrl: "", sourceUrl: "https://example.com/live", sourceLabel: "Example Association", lastVerifiedOn: "2026-12-01", seedOnly: false, eligibilityBreed: liveBreed || "thoroughbred", seedFilled: liveBreed ? [] : ["eligibility_breed"] },
          { id: "race-seed", name: "Seed Stakes", year: 2027, grade: "", trackId: "", status: "draft", formUrl: "https://example.com/seed.pdf", sourceUrl: "", sourceLabel: "", lastVerifiedOn: null, seedOnly: true },
        ],
      });
    }
    if (path === "/api/admin/nominations/deadlines" && request.method() === "GET") {
      return json({
        deadlines: [
          { id: "d-draft", raceId: "race-draft", label: "Nomination payment", kind: "original_nomination", dueOn: "2027-03-01", amountCents: 50000, basis: "postmark", status: "draft", verification: "unverified", formUrl: "https://example.com/forms/draft.pdf", sourceUrl: "", sourceLabel: "", lastVerifiedOn: null, seedOnly: false },
          { id: "d-seed", raceId: "race-seed", label: "Seed payment", kind: "sustaining", dueOn: "2027-04-01", amountCents: null, basis: "unknown", status: "draft", verification: "unverified", formUrl: "", sourceUrl: "", sourceLabel: "", lastVerifiedOn: null, seedOnly: true },
        ],
      });
    }
    if (path === "/api/admin/nominations/races/race-draft/publish") {
      publishTries += 1;
      if (publishTries === 1) return json({ error: "Verify and publish at least one deadline from its official source first.", code: "no_verified_deadline" }, 409);
      raceStatus = "published";
      return json({ race: { id: "race-draft", status: "published" } });
    }
    if (path === "/api/admin/nominations/races/race-live/publish") {
      liveBreed = String((request.postDataJSON() as { eligibilityBreed?: string }).eligibilityBreed ?? "");
      return json({ race: { id: "race-live", status: "published" } });
    }
    if (path === "/api/admin/nominations/races/race-live/unpublish") return json({ race: { id: "race-live", status: "draft" } });
    if (path === "/api/admin/nominations/deadlines/d-draft/verify") return json({ deadline: { id: "d-draft" } });
    if (path === "/api/admin/nominations/changes") {
      return json({
        changes: [
          { id: "log-1", entity: "race", entityId: "race-draft", changedBy: "admin-1", changedAt: "2026-12-18T17:00:00.000Z", before: {}, after: { name: "Draft Futurity" }, reason: "published" },
          { id: "log-2", entity: "deadline", entityId: "d-draft", changedBy: "admin-1", changedAt: "2026-12-18T16:00:00.000Z", before: {}, after: { label: "Nomination payment" }, reason: "verified and published" },
        ],
      });
    }
    if (path === "/api/admin/nominations/verify-batches") {
      return json({
        batches: [
          { id: BATCH, createdBy: "admin-1", scope: "all_drafts", raceIds: [], createdAt: "2026-12-16T18:00:00.000Z", undoneAt: batchUndone ? "2026-12-18T18:00:00.000Z" : null, undoneBy: null, counts: { races: 3, deadlines: 5, documents: 2 } },
        ],
      });
    }
    if (path === "/api/admin/nominations/unverify-bulk") {
      const body = request.postDataJSON() as { dryRun?: boolean };
      if (!body.dryRun) batchUndone = true;
      return json({ found: true, dryRun: body.dryRun === true, batchId: BATCH, counts: { races: 2, deadlines: 4, documents: 2 }, skipped: [{ entity: "race", id: "r9", reason: "changed since the batch" }] });
    }
    return route.fallback();
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/nominations?section=races");
  const draft = page.locator("li.nom-card", { has: page.getByText("Draft Futurity", { exact: true }) });
  const live = page.locator("li.nom-card", { has: page.getByText("Live Derby", { exact: true }) });
  const seed = page.locator("li.nom-card", { has: page.getByText("Seed Stakes", { exact: true }) });
  await expect(seed.getByText(/Stakes seed file only/)).toBeVisible();
  await expect(seed.getByRole("button")).toHaveCount(0);
  await expect(live.getByText("Example Association · last verified Dec 1, 2026")).toBeVisible();

  await draft.getByRole("button", { name: "Publish…" }).click();
  await expect(draft.getByLabel("Official link (https)")).toHaveValue("https://example.com/forms/draft.pdf");
  await draft.getByLabel("Last verified against it").fill("2026-12-10");
  await draft.getByLabel("Source label").fill("Example Association");
  await expect(draft.getByRole("button", { name: "Publish race" })).toBeDisabled();
  await draft.getByRole("button", { name: "Quarter Horse" }).click();
  await draft.getByRole("button", { name: "Publish race" }).click();
  await expect(draft.getByRole("alert")).toHaveText("Verify and publish at least one deadline from its official source first.");
  await shot(page, "nominations-admin-publish-refused-390", ".nom");
  await draft.getByRole("button", { name: "Publish race" }).click();
  await expect(draft.getByText(/^Published\. Members can see this race/)).toBeVisible();
  const publish = calls.filter((call) => call.path.endsWith("/race-draft/publish"));
  expect(publish).toHaveLength(2);
  expect(publish[1].body).toEqual({ officialUrl: "https://example.com/forms/draft.pdf", lastVerifiedOn: "2026-12-10", sourceLabel: "Example Association", eligibilityBreed: "quarter_horse" });

  // A live race whose breed only the seed file has: staff choose it, and the race stays published.
  await live.getByRole("button", { name: "Set breed…" }).click();
  await expect(live.getByRole("button", { name: "Thoroughbred" })).toHaveAttribute("aria-pressed", "false");
  await expect(live.getByRole("button", { name: "Save breed" })).toBeDisabled();
  await live.getByRole("button", { name: "Thoroughbred" }).click();
  await live.getByRole("button", { name: "Save breed" }).click();
  await expect(live.getByText("Breed saved. The race stayed published.")).toBeVisible();
  await expect(live.getByRole("button", { name: "Set breed…" })).toHaveCount(0);
  expect(liveBreed).toBe("thoroughbred");

  await live.getByRole("button", { name: "Take offline" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take offline" }).click();
  await expect(live.getByText("Taken offline. Its deadlines keep their verification.")).toBeVisible();
  expect(calls.some((call) => call.path.endsWith("/race-live/unpublish"))).toBe(true);

  await page.goto("/admin/nominations?section=deadlines");
  const deadline = page.locator("li.nom-card", { has: page.getByText("Nomination payment", { exact: true }) });
  const seedDeadline = page.locator("li.nom-card", { has: page.getByText("Seed payment", { exact: true }) });
  await expect(deadline.getByText(/Draft Futurity/)).toBeVisible();
  await expect(seedDeadline.getByRole("button")).toHaveCount(0);
  await deadline.getByRole("button", { name: "Verify…" }).click();
  await deadline.getByLabel("Last verified against it").fill("2026-12-11");
  await deadline.getByRole("button", { name: "Verify only" }).click();
  await expect(deadline.getByText("Verified. It stays hidden until you publish it.")).toBeVisible();
  const verify = calls.find((call) => call.path.endsWith("/d-draft/verify"));
  expect(verify?.body).toEqual({ officialUrl: "https://example.com/forms/draft.pdf", lastVerifiedOn: "2026-12-11", sourceLabel: "", publish: false });
  // The add-deadline race picker shows its current race (the first stored race, Draft Futurity).
  const racePicker = page.locator("form.nom-form").getByRole("button", { name: "Draft Futurity", exact: true });
  await expect(racePicker).toBeVisible();
  await racePicker.click();
  await expect(page.getByRole("option", { name: "Seed Stakes" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto("/admin/nominations?section=history");
  await expect(page.getByRole("heading", { name: "Change log" })).toBeVisible();
  await expect(page.getByText("verified and published")).toBeVisible();
  await expect(page.getByText("Draft Futurity")).toBeVisible();
  await shot(page, "nominations-admin-history-390", ".nom");

  await page.goto("/admin/nominations?section=races");
  const batches = page.getByRole("region", { name: "Earlier bulk batches" });
  await expect(batches.getByText("3 races · 5 deadlines · 2 documents")).toBeVisible();
  await batches.getByRole("button", { name: "Check undo…" }).click();
  await expect(batches.getByText(/Would revert 2 races, 4 deadlines, and 2 documents\. 1 changed since/)).toBeVisible();
  await batches.getByRole("button", { name: "Undo this batch" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Undo batch" }).click();
  await expect(batches.getByText(/Undone: 2 races, 4 deadlines, 2 documents\. 1 skipped/)).toBeVisible();
  const undos = calls.filter((call) => call.path === "/api/admin/nominations/unverify-bulk");
  expect(undos.map((call) => call.body)).toEqual([
    { batchId: BATCH, dryRun: true },
    { batchId: BATCH, dryRun: false },
  ]);
  await expect(batches.getByText(/undone/)).toBeVisible();
  await expect(page.locator(".nom select, .nom input[type='checkbox'], .nom input[type='date']")).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-admin-races-actions-1280", ".nom");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("the Shop shows Fits your horses from the race list alone, and the filter keeps only those races", async ({ page }) => {
  await ready(page);
  await install(page, {});
  const scheduleCalls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/nominations/my-schedule") scheduleCalls.push(request.url());
  });
  await page.route("**/api/nominations/races**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/nominations/races") return route.fallback();
    const races = searchRaces.map((race) => ({ ...race, fitsHorseCount: race.id === "race-ca" ? 2 : 0, fitsYourHorses: race.id === "race-ca" }));
    return route.fulfill({ json: { total: races.length, limit: 100, offset: 0, races, items: [] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  const preview = page.locator(".nom").getByText("Fits your horses · 2").first();
  await expect(preview).toBeVisible();
  expect(scheduleCalls).toHaveLength(0);
  await expect(page.getByText(/Fits your horses · \d/)).toHaveCount(await page.getByText("Fits your horses · 2").count());

  await page.getByRole("button", { name: "Fits my horses" }).click();
  await expect(page).toHaveURL(/fits=1/);
  await expect(page.getByRole("link", { name: "Preview Cup" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Practice Futurity" })).toHaveCount(0);
  await shot(page, "nominations-shop-fits-390", ".nom");
});
