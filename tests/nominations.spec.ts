import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const YEARLING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MARE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FOAL = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const WEANLING = "11111111-1111-4111-8111-111111111101";
const RACE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const FUTURITY = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const shots = "/opt/cursor/artifacts";

function isoShift(days: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const next = new Date(Date.UTC(read("year"), read("month") - 1, read("day") + days));
  return next.toISOString().slice(0, 10);
}

const soon = isoShift(1);
const next = isoShift(2);
const later = isoShift(3);
const after = isoShift(4);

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

function horse(id: string, name: string, year: number) {
  return {
    id,
    ownerId: USER,
    name,
    breed: "Quarter Horse",
    sex: "colt",
    foaledYear: year,
    color: "Bay",
    sire: "Example Sire",
    dam: "Example Mare",
    status: "training",
    trainer: "Demo Trainer",
    location: "Sample Farm",
    foalingState: "",
    description: "A clearly fake example horse for the nominations preview.",
    visibility: "members",
    coverImageId: null,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine: true,
    role: "lead",
    careAccess: "lead",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    images: [],
    records: [],
    owner: { id: USER, name: "Example Owner", headline: "", isFollowing: false, me: true },
    owners: [],
  };
}

const schedule = [
  {
    horseId: WEANLING,
    horseName: "Demo Weanling",
    ageBand: "weanling",
    raceId: RACE,
    raceName: "Preview Cup",
    deadlineId: "d-wean",
    label: "Sustaining payment",
    dueOn: soon,
    amountCents: 20000,
    payeeName: "Example Association",
    paymentUrl: "https://example.com/pay/preview-cup",
    paymentUrlVerified: true,
    paymentStatus: "unpaid",
  },
  {
    horseId: YEARLING,
    horseName: "Preview Yearling",
    ageBand: "yearling",
    raceId: RACE,
    raceName: "Preview Cup",
    deadlineId: "d-year",
    label: "Sustaining payment",
    dueOn: next,
    amountCents: 25000,
    payeeName: "Example Association",
    paymentUrl: "https://example.com/pay/preview-cup",
    paymentUrlVerified: true,
    paymentStatus: "unpaid",
  },
  {
    horseId: FOAL,
    horseName: "Sample Foal",
    ageBand: "foal",
    raceId: RACE,
    raceName: "Preview Cup",
    deadlineId: "d-foal",
    label: "Late nomination",
    dueOn: later,
    amountCents: 50000,
    payeeName: "Example Association",
    paymentUrl: "https://example.com/pay/preview-cup",
    paymentUrlVerified: true,
    paymentStatus: "unpaid",
  },
  {
    horseId: MARE,
    horseName: "Example Mare",
    expectedFoal: true,
    damName: "Example Mare",
    foalYear: 2027,
    raceId: FUTURITY,
    raceName: "Practice Futurity",
    deadlineId: "d-foal-2027",
    label: "Original nomination",
    dueOn: after,
    amountCents: 15000,
    payeeName: "Demo Office",
    paymentUrl: "https://example.com/not-verified",
    paymentUrlVerified: false,
    howToPay: "Mail a check. Payable to Demo Office.",
    paymentStatus: "unpaid",
  },
];

const races = [
  {
    id: RACE,
    name: "Preview Cup",
    year: 2027,
    grade: "G1",
    trackId: "track-example",
    trackName: "Example Downs",
    regionIds: ["region-sample"],
    nextDueOn: soon,
    nextLabel: "Sustaining payment",
    nextAmountCents: 25000,
    deadlines: [{ dueOn: soon, label: "Sustaining payment" }],
  },
  {
    id: FUTURITY,
    name: "Practice Futurity",
    year: 2027,
    grade: "",
    trackId: "track-demo",
    trackName: "Demo Park",
    regionIds: ["region-sample"],
    nextDueOn: after,
    nextLabel: "Original nomination",
    nextAmountCents: 15000,
    deadlines: [{ dueOn: after, label: "Original nomination" }],
  },
];

const raceDetail = {
  id: RACE,
  name: "Preview Cup",
  year: 2027,
  grade: "G1",
  trackName: "Example Downs",
  distance: "400 yards",
  eligibilityNote: "Example race for a yearling. Not a real stakes race.",
  formUrl: "https://example.com/forms/preview-cup",
  sourceLabel: "Example Downs form",
  sourceUrl: "https://example.com/forms/preview-cup",
  lastVerifiedOn: "2026-12-01",
  deadlines: [
    {
      id: "d-year",
      label: "Sustaining payment",
      dueOn: soon,
      basis: "postmark",
      graceDays: 2,
      graceNote: "Example grace printed on the form.",
      amountCents: 25000,
      payeeName: "Example Association",
      paymentUrl: "https://example.com/pay/preview-cup",
      paymentUrlVerified: true,
      formUrl: "https://example.com/forms/preview-cup",
      sourceLabel: "Example Downs form",
      sourceUrl: "https://example.com/forms/preview-cup",
      lastVerifiedOn: "2026-12-01",
    },
  ],
};

async function install(page: Page, options: { signedIn?: boolean; flag?: boolean; role?: string; empty?: boolean }) {
  const flag = options.flag !== false;
  const signedIn = options.signedIn !== false;
  const user = { ...member, role: options.role ?? "member", platformRole: options.role ?? "member" };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json(signedIn ? { user, passSeconds: 3600 } : { user: null });
    if (path === "/api/features")
      return json(
        flag
          ? {
              nominationsCalendar: true,
              ownershipStates: false,
              workoutVideos: false,
              registryDocumentCenter: false,
              registryFilings: false,
              filingWizard: false,
              breedConfirmation: false,
              transfers: false,
            }
          : {},
      );
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: false });
    if (path === "/api/nominations/my-schedule") return json({ items: options.empty ? [] : schedule });
    if (path === "/api/nominations/regions") return json({ regions: [{ id: "region-sample", slug: "sample", name: "Sample Region" }] });
    if (path === "/api/nominations/tracks") return json({ tracks: [{ id: "track-example", name: "Example Downs" }, { id: "track-demo", name: "Demo Park" }] });
    if (path === "/api/nominations/races") return json({ races });
    if (path === `/api/nominations/races/${RACE}`) return json({ race: raceDetail });
    if (path === "/api/nominations/reminders" && route.request().method() === "GET")
      return json({ prefs: { enabled: false, daysBefore: [14, 5, 1], remindTrainers: false } });
    if (path === "/api/nominations/reminders") return json({ ok: true });
    if (path === `/api/nominations/horses/${YEARLING}/suggestions`)
      return json({
        eligible: Array.from({ length: 7 }, (_, i) => ({
          raceId: i === 0 ? RACE : `race-e-${i}`,
          raceName: i === 0 ? "Preview Cup" : `Eligible Cup ${i}`,
          trackName: "Example Downs",
          year: 2027,
          reasons: i === 0 ? ["Foaled 2025 -> 2025 crop"] : [`Eligible reason ${i}`],
        })),
        unclear: Array.from({ length: 7 }, (_, i) => ({
          raceId: i === 0 ? FUTURITY : `race-u-${i}`,
          raceName: i === 0 ? "Practice Futurity" : `Unclear Cup ${i}`,
          trackName: "Demo Park",
          year: 2027,
          reasons: i === 6 ? ["Add foaling state to check eligibility"] : ["Foaling state is not on the profile"],
          fixes: i === 6 ? [{ horseId: YEARLING, field: "stateBred", label: "Add foaling state to check eligibility" }] : [],
        })),
      });
    if (path === `/api/nominations/horses/${YEARLING}/nominations`)
      return json({
        canEdit: true,
        nominations: [
          {
            raceId: RACE,
            raceName: "Preview Cup",
            trackName: "Example Downs",
            status: "nominated",
            deadlines: raceDetail.deadlines,
          },
        ],
      });
    if (path === `/api/nominations/horses/${YEARLING}/schedule`) return json({ items: schedule.filter((item) => item.horseId === YEARLING) });
    if (path.startsWith("/api/nominations/horses/") && route.request().method() === "PUT") return json({ ok: true });
    if (path.startsWith("/api/nominations/horses/") && path.endsWith("/payments/") === false && route.request().method() === "PUT") return json({ ok: true });
    if (path.includes("/payments/") && route.request().method() === "PUT") return json({ ok: true });
    if (path === `/api/community/horses/${YEARLING}`) return json({ horse: horse(YEARLING, "Preview Yearling", 2025) });
    if (path === `/api/community/horses/${YEARLING}/posts`) return json({ posts: [], next: null });
    if (path === "/api/community/me")
      return json({
        person: {
          id: USER,
          name: "Example Owner",
          headline: "",
          me: true,
          horses: 0,
          starts: 0,
          wins: 0,
          earningsCents: 0,
          followers: 0,
          followingCount: 0,
          posts: 0,
          isFollowing: false,
          followsYou: false,
          inventoryOpen: true,
          lastActive: null,
          joinedAt: null,
        },
        settings: { headline: "", inventoryVisibility: "private", showEarnings: true, listed: false },
      });
    if (path === `/api/community/people/${USER}/horses`) return json({ horses: [], restricted: false });
    if (path === "/api/admin/nominations/races")
      return json({ races: [{ id: RACE, name: "Preview Cup", year: 2027, grade: "G1", status: "draft", trackId: "track-example" }] });
    if (path === "/api/admin/nominations/deadlines")
      return json({ deadlines: [{ id: "d-year", raceId: RACE, label: "Sustaining payment", dueOn: soon, status: "draft", verification: "unverified" }] });
    if (path === "/api/admin/nominations/payees")
      return json({
        payees: [{ id: "pay-1", name: "Example Association", payableTo: "Preview Cup", howToPay: "Card on the association page.", paymentUrl: "https://example.com/pay/preview-cup", paymentUrlVerified: true, status: "verified" }],
      });
    if (path === "/api/admin/nominations/staging")
      return json({ rows: [{ id: "stage-1", sheetTab: "Deadlines", rowNumber: 2, state: "new", summary: "Preview Cup sustaining lead" }] });
    if (path === "/api/admin/nominations/corrections")
      return json({ corrections: [{ id: "cor-1", message: "Example: the amount on the form is $250.", status: "open", raceName: "Preview Cup", deadlineLabel: "Sustaining payment" }] });
    if (path.startsWith("/api/admin/nominations")) return json({ ok: true, rows: [] });
    return json({});
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  // The horse profile scrolls inside a fixed panel on a phone. Let that panel
  // grow so a full-page shot includes Nominations and Suggested races.
  await page.evaluate(() => {
    const horse = document.querySelector(".cm-horse-page");
    if (horse instanceof HTMLElement) {
      horse.style.position = "relative";
      horse.style.inset = "auto";
      horse.style.overflow = "visible";
      horse.style.height = "auto";
    }
  });
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
}

test("nominations stay hidden until the flag is on", async ({ page }) => {
  await ready(page);
  await install(page, { flag: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nominations" })).toHaveCount(0);
});

test("a signed-out visitor is asked to sign in when the flag is on", async ({ page }) => {
  await ready(page);
  await install(page, { signedIn: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page).toHaveURL(/\/login/);
  await shot(page, "nominations-signin-390");
});

test("my schedule, pay flow, suggestions, and screenshots", async ({ page }) => {
  test.setTimeout(180_000);
  await ready(page);
  await install(page, {});
  const marked: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && request.url().includes("/payments/")) marked.push(request.postData() ?? "");
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
  await expect(page.getByText("Example Mare 2027 foal")).toBeVisible();
  await expect(page.getByText("Preview Yearling")).toBeVisible();
  await expect(page.getByText("Sample Foal")).toBeVisible();
  await expect(page.getByText("Demo Weanling")).toBeVisible();
  await expect(page.getByText("Mail a check. Payable to Demo Office.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay Demo Office" })).toHaveCount(0);
  await expect(page.getByText("Online payment coming soon")).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.locator(".nom select, .nom input[type='checkbox'], .nom input[type='date']")).toHaveCount(0);

  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Pay Example Association" }).first().click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/example\.com\/pay\/preview-cup/);
  await popup.close();
  await expect(page.getByText("Did you pay?").first()).toBeVisible();
  await page.getByRole("button", { name: "Mark as paid" }).first().click();
  await expect.poll(() => marked.length).toBeGreaterThan(0);
  expect(marked[0]).toContain("paid");

  await shot(page, "nominations-schedule-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("link", { name: "Nominations" })).toBeVisible();
  await shot(page, "nominations-schedule-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Reminders" }).click();
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();
  await shot(page, "nominations-reminders-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-reminders-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations/calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "All regions" })).toBeVisible();
  await shot(page, "nominations-calendar-list-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-calendar-list-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Month" }).click();
  await expect(page.getByRole("button", { name: "Previous" })).toBeVisible();
  await shot(page, "nominations-calendar-month-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-calendar-month-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nominations/races/${RACE}`);
  await expect(page.getByRole("heading", { name: "Preview Cup" })).toBeVisible();
  await expect(page.getByText("As published, verify with the track.")).toBeVisible();
  await expect(page.getByText(/Source/).first()).toBeVisible();
  await expect(page.getByText(/Last verified/).first()).toBeVisible();
  const form = page.getByRole("link", { name: /Official form/ }).first();
  await expect(form).toHaveAttribute("target", "_blank");
  await shot(page, "nominations-race-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-race-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${YEARLING}`);
  await expect(page.getByRole("heading", { name: "Suggested races" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Eligibility unclear" })).toBeVisible();
  await expect(page.getByText("Foaled 2025 · eligible for the 2025 crop")).toBeVisible();
  await expect(page.getByText("Foaling state missing")).toBeVisible();
  await expect(page.locator("#suggested-races .nom-reason", { hasText: "Add foaling state to check eligibility" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add foaling state to check eligibility" })).toBeVisible();
  await expect(page.getByText("Eligible Cup 6")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show all (7)" })).toHaveCount(2);
  await shot(page, "nominations-foal-suggestions-390");
  await shot(page, "nominations-horse-390");
  await page.getByRole("button", { name: "Show all (7)" }).first().click();
  await expect(page.getByText("Eligible Cup 6")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-horse-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Add foaling state to check eligibility" }).click();
  await expect(page.locator("#horse-field-foalingState")).toBeFocused();
  await shot(page, "nominations-foaling-state-390");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
  await shot(page, "nominations-upcoming-home-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-upcoming-home-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
  await shot(page, "nominations-upcoming-horses-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-upcoming-horses-1280");

  await page.setViewportSize({ width: 1280, height: 900 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("admin screens and an empty schedule", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await install(page, { role: "admin" });
  for (const [section, heading] of [
    ["races", "Nominations"],
    ["deadlines", "Nominations"],
    ["payees", "Nominations"],
    ["import", "Import leads into staging"],
    ["verify", "Preview Cup sustaining lead"],
    ["corrections", "Preview Cup"],
  ] as const) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/nominations?section=${section}`);
    await expect(page.locator(".nom").getByText(heading).first()).toBeVisible();
    await expect(page.locator(".nom select, .nom input[type='checkbox'], .nom input[type='date']")).toHaveCount(0);
    await shot(page, `nominations-admin-${section}-390`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await shot(page, `nominations-admin-${section}-1280`);
  }

  await install(page, { empty: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("tab", { name: "Shop" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await shot(page, "nominations-empty-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-empty-1280");
});

test("staging verify says published only when the server confirms it, and shows the server's reasons", async ({ page }) => {
  await ready(page);
  await install(page, { role: "admin" });
  const answers = [
    { status: 400, json: { error: "Last verified can't be in the future.", code: "invalid" } },
    { status: 200, json: { deadline: { id: "d-year" }, raceId: RACE, published: false, publishProblem: "A cancelled race can't be published." } },
    { status: 200, json: { deadline: { id: "d-year" }, raceId: RACE, published: true, publishProblem: null } },
  ];
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/admin/nominations/staging/stage-1/verify", async (route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    const answer = answers[Math.min(bodies.length - 1, answers.length - 1)];
    return route.fulfill({ status: answer.status, json: answer.json });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/nominations?section=verify");
  const panel = page.locator(".nom-admin").filter({ hasText: "Preview Cup sustaining lead" });
  const submit = async () => {
    await panel.getByRole("button", { name: "Verify", exact: true }).click();
    await panel.getByLabel("Official form URL").fill("https://example.com/forms/preview-cup.pdf");
    await panel.getByLabel("Last verified").fill("2026-12-01");
    await panel.getByRole("button", { name: "Verify and publish" }).click();
  };

  await submit();
  await expect(panel.getByRole("alert")).toHaveText("Last verified can't be in the future.");

  await panel.getByRole("button", { name: "Verify and publish" }).click();
  await expect(panel.getByRole("status")).toHaveText(
    "Verified, but the race is not published yet, so members can't see it. A cancelled race can't be published.",
  );
  await expect(panel.getByText("Members can see this deadline.")).toHaveCount(0);

  await submit();
  await expect(panel.getByRole("status")).toHaveText("Verified and published. Members can see this deadline.");
  expect(bodies).toHaveLength(3);
  for (const body of bodies) {
    expect(body).toMatchObject({ officialUrl: "https://example.com/forms/preview-cup.pdf", lastVerifiedOn: "2026-12-01", publish: true });
  }
});

test("nomination controls are at least 44px and do not overflow", async ({ page }) => {
  await ready(page);
  await install(page, {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
  const small = await page.locator(".nom button, .nom a.nom-btn, .nom a.nom-link").evaluateAll((elements) =>
    elements
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && (box.height < 44 || (box.width < 44 && box.height < 44));
      })
      .map((element) => (element.textContent ?? "").trim().slice(0, 40)),
  );
  expect(small).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

function monthKey(iso: string, delta = 0) {
  const [year, month] = iso.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthTitle(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1, 12)),
  );
}

test("calendar shows every page when the race list is longer than 50", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await install(page, {});
  const thisMonth = monthKey(isoShift(0));
  const nextMonth = monthKey(isoShift(0), 1);
  const longName = "Long Name Championship of the Southern California Futurity Series";
  const catalog = [
    ...Array.from({ length: 55 }, (_, index) => {
      const n = index + 1;
      const day = String((index % 27) + 1).padStart(2, "0");
      return {
        id: `paged-${n}`,
        name: n === 2 ? longName : `Paged Stakes ${n}`,
        year: 2027,
        grade: "",
        trackId: "track-example",
        trackName: "Example Downs",
        regionIds: ["region-sample"],
        regionSlugs: ["sample"],
        nextDueOn: `${thisMonth}-${day}`,
        nextLabel: "Sustaining payment",
        deadlines: [{ dueOn: `${thisMonth}-${day}`, label: "Sustaining payment", kind: "deadline" }],
      };
    }),
    {
      id: "paged-january",
      name: "January Stakes",
      year: 2027,
      grade: "",
      trackId: "track-example",
      trackName: "Example Downs",
      regionIds: ["region-sample"],
      regionSlugs: ["sample"],
      nextDueOn: `${nextMonth}-10`,
      nextLabel: "Sustaining payment",
      deadlines: [{ dueOn: `${nextMonth}-10`, label: "Sustaining payment", kind: "deadline" }],
    },
  ];
  const calls: { limit: string | null; offset: string | null; month: string | null }[] = [];
  await page.route("**/api/nominations/races*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/nominations/races") return route.fallback();
    const month = url.searchParams.get("month");
    const requested = Number(url.searchParams.get("limit")) || 50;
    const limit = Math.min(50, Math.max(1, requested));
    const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
    calls.push({ limit: url.searchParams.get("limit"), offset: url.searchParams.get("offset"), month });
    const matched = catalog.filter((race) => !month || String(race.nextDueOn).startsWith(month));
    return route.fulfill({
      json: { total: matched.length, limit, offset, races: matched.slice(offset, offset + limit) },
    });
  });

  async function fits(width: number) {
    const box = await page.evaluate(() => {
      const root = document.documentElement;
      const offenders = [...document.querySelectorAll(".nom *")]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 1 && rect.right > root.clientWidth + 1;
        })
        .slice(0, 6)
        .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 60)}`);
      return { overflow: root.scrollWidth - root.clientWidth, offenders };
    });
    expect(box.overflow, `horizontal overflow at ${width}: ${box.offenders.join(", ")}`).toBeLessThanOrEqual(1);
    expect(box.offenders, `clipped calendar content at ${width}`).toEqual([]);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations/calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Paged Stakes 55", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: longName, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "January Stakes", exact: true })).toBeVisible();
  await expect(page.locator(".nom-list > li")).toHaveCount(56);
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("Loading more races…")).toHaveCount(0);
  expect(calls.some((call) => call.limit === "100" && call.offset === "0" && !call.month)).toBe(true);
  expect(calls.some((call) => call.offset === "50" && !call.month)).toBe(true);
  mkdirSync(shots, { recursive: true });

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await page.getByRole("link", { name: longName, exact: true }).scrollIntoViewIfNeeded();
    await fits(width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${shots}/nominations_calendar_paged_${width}.png` });
    await page.getByRole("link", { name: "Paged Stakes 55", exact: true }).scrollIntoViewIfNeeded();
    await fits(width);
    await page.screenshot({ path: `${shots}/nominations_calendar_race_55_${width}.png` });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Month" }).click();
  await expect.poll(() => calls.some((call) => call.month === thisMonth && call.limit === "100" && call.offset === "0")).toBe(true);
  await expect.poll(() => calls.some((call) => call.month === thisMonth && call.offset === "50")).toBe(true);
  await expect(page.getByRole("heading", { name: monthTitle(thisMonth) })).toBeVisible();
  await expect(page.getByRole("link", { name: "January Stakes", exact: true })).toHaveCount(0);
  await expect(page.getByText("Loading more races…")).toHaveCount(0);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await fits(width);
    await page.screenshot({ path: `${shots}/nominations_calendar_month_${width}.png` });
  }

  const marked = calls.length;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => calls.slice(marked).some((call) => call.month === nextMonth && call.limit === "100")).toBe(true);
  await expect(page.getByRole("heading", { name: monthTitle(nextMonth) })).toBeVisible();
  await expect(page.getByRole("link", { name: "January Stakes", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Paged Stakes 55", exact: true })).toHaveCount(0);
  await fits(390);
});

test("a deadline with eligible horses loads each horse and never an empty id", async ({ page }) => {
  const paths: string[] = [];
  const shared = {
    raceId: RACE,
    raceName: "Preview Cup",
    deadlineId: "d-shared",
    label: "Sustaining payment",
    dueOn: soon,
    amountCents: 20000,
    payeeName: "Example Association",
    paymentUrl: "https://example.com/pay/preview-cup",
    paymentUrlVerified: true,
    paymentStatus: "unpaid",
    eligibleHorses: [
      { id: WEANLING, name: "Demo Weanling", status: "nominated" },
      { id: "", name: "No id" },
      { name: "Also missing" },
      { id: YEARLING, name: "Preview Yearling", status: "nominated" },
    ],
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/api/nominations/")) paths.push(path);
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") return json({ items: [shared] });
    if (path === "/api/nominations/reminders") return json({ prefs: { enabled: false, daysBefore: [14, 7, 1], remindTrainers: false } });
    if (path === `/api/nominations/races/${RACE}/documents`) return json({ documents: [] });
    if (path.includes("/documents") || path.includes("/reminders")) return json({ documents: [], reminders: [] });
    return json({});
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=mine");
  await expect(page.getByRole("heading", { name: "Demo Weanling" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByText("No id")).toHaveCount(0);
  await expect(page.getByText("Also missing")).toHaveCount(0);
  expect(paths.some((item) => item.includes("//") || item.includes("/horses//"))).toBe(false);
  await page.goto(`/nominations/races/${RACE}`);
  await expect.poll(() => paths.filter((item) => item.includes("/documents") || item.endsWith("/reminders"))).toEqual(expect.arrayContaining([
    `/api/nominations/horses/${WEANLING}/nominations/${RACE}/documents`,
    `/api/nominations/horses/${YEARLING}/nominations/${RACE}/documents`,
    `/api/nominations/horses/${WEANLING}/deadlines/d-shared/reminders`,
    `/api/nominations/horses/${YEARLING}/deadlines/d-shared/reminders`,
  ]));
  expect(paths.some((item) => item.includes("//") || item.includes("/horses//"))).toBe(false);
  await expect.poll(() => paths.includes(`/api/nominations/races/${RACE}/documents`)).toBe(true);
});

test("owners accept a co-owner's waiting change, and a waiting save is never shown as saved", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await install(page, {});
  let pending = [
    {
      id: "change-1",
      horseId: YEARLING,
      raceId: RACE,
      raceName: "Preview Cup",
      raceYear: 2027,
      deadlineId: null,
      deadlineLabel: null,
      dueOn: null,
      kind: "nomination",
      subject: "horse",
      payload: { status: "nominated" },
      proposedBy: { id: "co-1", name: "Sample Coowner" },
      mine: false,
      canAccept: true,
      canDecline: true,
      createdAt: "2026-12-18T00:00:00.000Z",
    },
  ];
  let listed = 0;
  const answered: string[] = [];
  await page.route(`**/api/nominations/horses/${YEARLING}/changes**`, async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "GET" && url.pathname.endsWith("/changes")) {
      listed += 1;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ changes: pending }) });
    }
    answered.push(url.pathname);
    pending = [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.route(`**/api/nominations/horses/${YEARLING}/nominations/race-e-*`, async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    pending = [
      {
        id: "change-2",
        horseId: YEARLING,
        raceId: "race-e-1",
        raceName: "Eligible Cup 1",
        raceYear: 2027,
        deadlineId: null,
        deadlineLabel: null,
        dueOn: null,
        kind: "nomination",
        subject: "horse",
        payload: { status: "nominated" },
        proposedBy: { id: USER, name: "You" },
        mine: true,
        canAccept: false,
        canDecline: true,
        createdAt: "2026-12-18T01:00:00.000Z",
      },
    ];
    return route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ pending: true, change: { id: "change-2", horseId: YEARLING, raceId: "race-e-1", kind: "nomination" } }),
    });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${YEARLING}`);
  const panel = page.getByRole("region", { name: "Waiting for approval" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Sample Coowner")).toBeVisible();
  await expect(panel.getByText(/wants to mark .* for Preview Cup/)).toBeVisible();
  await shot(page, "nominations-approvals-390");
  await panel.getByRole("button", { name: "Accept" }).click();
  await expect(panel.getByText("Change accepted and saved.")).toBeVisible();
  expect(answered).toEqual([`/api/nominations/horses/${YEARLING}/changes/change-1/accept`]);

  const before = listed;
  const offer = page.locator("li.nom-card", { has: page.getByText("Eligible Cup 1", { exact: true }) });
  const pointedBefore = await page.getByText("Pointed at this race").count();
  await offer.getByRole("button", { name: "Point to this race" }).click();
  await expect(offer.getByText("Waiting for another owner to accept")).toBeVisible();
  await expect(offer.getByRole("button", { name: "Point to this race" })).toHaveCount(0);
  await expect(page.getByText("Pointed at this race")).toHaveCount(pointedBefore);
  await expect.poll(() => listed).toBeGreaterThan(before);
  await expect(panel.getByText(/asked to mark .* for Eligible Cup 1/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Withdraw" })).toBeVisible();
  await expect(panel.getByText("Change accepted and saved.")).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "nominations-approvals-1280");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("a payee's payment link is marked verified only with the official link and day", async ({ page }) => {
  await ready(page);
  await install(page, { role: "admin" });
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/admin/nominations/payees", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 201, json: { payee: { id: "pay-2" } } });
  });
  await page.goto("/admin/nominations?section=payees");
  await page.getByLabel("Payee name").fill("Practice Association");
  const add = page.getByRole("button", { name: "Add payee" });
  await expect(add).toBeEnabled();
  await page.getByRole("button", { name: "Mark payment link verified" }).click();
  await expect(add).toBeDisabled();
  await page.getByLabel("Official link (https)").fill("https://example.com/official-form");
  await page.getByLabel("Last verified against it").fill("2026-12-01");
  await add.click();
  await expect(page.getByText("Payee saved.")).toBeVisible();
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ status: "verified", officialUrl: "https://example.com/official-form", lastVerifiedOn: "2026-12-01" });
});
