import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = ["/opt/cursor/artifacts", "/cursor/stores/self/nominations-search"];
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function denver(dayShift = 0) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const date = new Date(Date.UTC(read("year"), read("month") - 1, read("day") + dayShift));
  const iso = date.toISOString().slice(0, 10);
  return { iso, month: iso.slice(0, 7) };
}

const today = denver();
const soon = denver(2);

function user() {
  return {
    id: USER,
    username: "owner",
    displayName: "Example Owner",
    role: "member",
    platformRole: "member",
    emailVerified: true,
    profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
    preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
  };
}

const horses = Array.from({ length: 12 }, (_, index) => ({
  id: `horse-${index}`,
  name: index === 0 ? "Aintnoloveinoaklahoma" : `Eligible Horse ${index}`,
  status: "eligible" as const,
}));

const races = [
  {
    id: "champ",
    name: "Champion of Champions",
    year: 2027,
    grade: "G1",
    state: "CA",
    purseCents: 200000000,
    distance: "440 yards",
    age: { min: 3 },
    sex: [],
    summary: "3 & up",
    formUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
    eligibility: { breed: "quarter_horse", sexes: [], ageMin: 3, ageMax: null, summary: "3 & up" },
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: soon.iso, amountCents: 250000 },
  },
];

function nominatedRow() {
  return {
    dueOn: soon.iso,
    raceId: "champ",
    raceName: "Champion of Champions",
    deadlineId: "d1",
    label: "Sustaining payment",
    amountCents: 250000,
    kind: "deadline",
    type: "deadline",
    paymentStatus: "unpaid",
    race: { trackName: "Los Alamitos Race Course", breed: "quarter_horse" },
    eligibleHorses: [{ id: "horse-11", name: "Eligible Horse 11", status: "nominated" }, ...horses.slice(0, 2)],
    count: 3,
  };
}

function monthRows(month: string) {
  return [
    {
      ...nominatedRow(),
      dueOn: `${month}-01`,
      status: "passed",
      raceId: "primero",
      raceName: "El Primero Del Ano Derby",
      deadlineId: "d-pass",
      eligibleHorses: horses,
      count: horses.length,
    },
    {
      ...nominatedRow(),
      dueOn: month === today.month ? today.iso : `${month}-15`,
      raceId: "maiden",
      raceName: "Los Alamitos Maiden",
      deadlineId: "d-today",
      eligibleHorses: horses,
      count: 12,
      status: undefined,
    },
    {
      ...nominatedRow(),
      dueOn: month === today.month ? today.iso : `${month}-16`,
      raceName: "Ed Burke Memorial",
      deadlineId: "d-ed",
      eligibleHorses: horses.slice(0, 2),
      count: 2,
    },
    {
      ...nominatedRow(),
      dueOn: month === today.month ? today.iso : `${month}-17`,
      raceName: "Heritage Place Futurity",
      deadlineId: "d-her",
      eligibleHorses: horses.slice(0, 1),
      count: 1,
    },
  ];
}

async function install(page: Page, mode: "ok" | "empty" | "error" | "slow" = "ok") {
  const saved: { daysBefore?: number[]; enabled?: boolean }[] = [];
  let reminderDays = [14, 7, 1];
  const hits: string[] = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.startsWith("/api/nominations/")) hits.push(`${route.request().method()} ${path}${url.search}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (mode === "slow" && path === "/api/nominations/my-schedule") await new Promise((resolve) => setTimeout(resolve, 400));
    if (path === "/api/auth/session") return json({ user: user(), passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/community/me") return json({ person: null });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "CA", name: "California", count: 1 }], tracks: [], unmapped: [], unsetBreed: 0 });
    if (path === "/api/nominations/my-schedule") {
      if (mode === "error" && url.searchParams.get("month")) return json({ message: "The calendar couldn't be loaded." }, 500);
      if (mode === "error" && !url.searchParams.get("month") && url.searchParams.get("tab-error") !== "mine") return json({ message: "down" }, 500);
      if (mode === "empty") return json({ items: [] });
      const month = url.searchParams.get("month");
      if (month) return json({ items: monthRows(month) });
      return json({ items: [nominatedRow()] });
    }
    if (path === "/api/nominations/races" && !url.pathname.includes("/races/")) {
      if (mode === "empty") return json({ races: [], total: 0 });
      return json({ races, total: races.length });
    }
    if (path === "/api/nominations/races/champ") {
      return json({
        race: {
          id: "champ",
          name: "Champion of Champions",
          year: 2027,
          grade: "G1",
          trackName: "Los Alamitos",
          track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
          state: "CA",
          distance: "440 yards",
          summary: "3 & up",
          eligibility: { breed: "quarter_horse", sexes: [], ageMin: 3, ageMax: null, summary: "3 & up" },
          purseAddedCents: 200000000,
          formUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
          deadlines: [{ id: "d1", label: "Sustaining payment", kind: "sustaining", dueOn: soon.iso, amountCents: 250000 }],
        },
      });
    }
    if (path === "/api/nominations/reminders" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { daysBefore?: number[]; enabled?: boolean };
      saved.push(body);
      if (Array.isArray(body.daysBefore)) reminderDays = body.daysBefore;
      return json({ enabled: body.enabled !== false, daysBefore: reminderDays, remindTrainers: false });
    }
    if (path === "/api/nominations/reminders") return json({ enabled: true, daysBefore: reminderDays, remindTrainers: false });
    return json({});
  });
  return { hits, saved };
}

async function shot(page: Page, name: string, focus?: string) {
  for (const dir of shots) mkdirSync(dir, { recursive: true });
  if (focus) {
    await page.locator(focus).evaluate((el) => {
      const bar = document.querySelector("header");
      const top = bar instanceof HTMLElement ? bar.getBoundingClientRect().height + 8 : 64;
      const y = el.getBoundingClientRect().top + window.scrollY - top;
      window.scrollTo(0, Math.max(0, y));
    });
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  for (const dir of shots) await page.screenshot({ path: `${dir}/${name}.png` });
}

async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
}

test("shop reaches nominate and pay in three taps", async ({ page }) => {
  await ready(page);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  await expect(page.getByRole("tab", { name: "Shop" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  await shot(page, "nominations-tab-shop-390");
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-tab-shop-768");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-tab-shop-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "View details" }).first().click();
  await expect(page.getByRole("heading", { name: "Champion of Champions" })).toBeVisible();
  await expect(page.getByText("3 & up · 440 yds")).toBeVisible();
  await expect(page.getByText("Last verified not recorded")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Nomination form · losalamitos.com" })).toBeVisible();
  await shot(page, "nominations-tab-race-390");
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-tab-race-768");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-tab-race-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Nominate & pay" }).click();
  await expect(page).toHaveURL(/\/nominations\/races\/champ\/pay/);
});

test("my nominations filters, calendar months, and reminders persist", async ({ page }) => {
  await ready(page);
  const { hits, saved } = await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("tab", { name: "My nominations" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Eligible Horse 11" })).toBeVisible();
  await page.getByRole("button", { name: "Unpaid" }).click();
  await expect(page).toHaveURL(/chip=unpaid/);
  await expect(page.getByText("Nominated").first()).toBeVisible();
  await shot(page, "nominations-tab-mine-390");
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-tab-mine-768");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-tab-mine-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Unpaid" }).click();
  await page.getByRole("button", { name: "Trials" }).click();
  await expect(page.getByRole("heading", { name: "Nothing matches these filters" })).toBeVisible();
  await page.getByRole("button", { name: "Trials" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  const beforeCalendar = hits.length;
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { name: "Los Alamitos Maiden" })).toBeVisible();
  await expect(page.getByText("Nothing falls on this day")).toHaveCount(0);
  const calendarCalls = hits.slice(beforeCalendar).filter((hit) => hit.includes("/api/nominations/my-schedule"));
  expect(calendarCalls).toHaveLength(1);
  await expect(page.locator("#nom-panel-calendar").getByText("Aintnoloveinoaklahoma").first()).toBeVisible();
  const align = await page.locator("#nom-panel-calendar .nom-horse-name").first().evaluate((el) => {
    const row = el.parentElement?.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return { gap: Math.round(box.x - (row?.x ?? 0)), direction: getComputedStyle(el.parentElement!).flexDirection };
  });
  expect(align.direction).toBe("row");
  expect(align.gap).toBeLessThanOrEqual(16);
  await expect(page.getByText("12 eligible · not nominated").first()).toBeVisible();
  await shot(page, "nominations-tab-calendar-390", ".nom-day-list");
  await page.getByRole("button", { name: "+9 more" }).click();
  await expect(page.locator("#nom-panel-calendar").getByText("Eligible Horse 9")).toBeVisible();
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-tab-calendar-768", ".nom-day-list");
  const beforeNext = hits.length;
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => hits.slice(beforeNext).filter((hit) => hit.includes("month=")).length).toBe(1);
  const beforePrev = hits.length;
  const started = Date.now();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByRole("heading", { name: "Los Alamitos Maiden" })).toBeVisible();
  expect(Date.now() - started).toBeLessThan(300);
  expect(hits.slice(beforePrev).filter((hit) => hit.includes("/api/nominations/"))).toHaveLength(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-tab-calendar-1440", ".nom-day-list");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Reminders" }).click();
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();
  await expect.poll(() => hits.filter((hit) => hit.startsWith("GET") && hit.includes("/api/nominations/reminders")).length).toBe(1);
  await expect(page.getByText("2 days and day-of stay on this phone")).toHaveCount(0);
  await page.getByRole("button", { name: "2 days" }).click();
  await page.getByRole("button", { name: "Day of" }).click();
  await page.getByRole("button", { name: "Save reminders" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  expect(saved.at(-1)?.daysBefore).toEqual([14, 7, 2, 1, 0]);
  await shot(page, "nominations-tab-reminders-390");
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-tab-reminders-768");
  await page.reload();
  await page.getByRole("tab", { name: "Reminders" }).click();
  await expect(page.getByRole("button", { name: "2 days" })).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-tab-reminders-1440");
});

test("old nomination links open the matching tab", async ({ page }) => {
  await ready(page);
  await install(page, "empty");
  await page.goto("/nominations?view=stakes&breed=quarter_horse");
  await expect(page).toHaveURL(/tab=shop/);
  await expect(page).not.toHaveURL(/view=stakes/);
  await page.goto("/nominations?window=unpaid");
  await expect(page).toHaveURL(/tab=mine/);
  await expect(page).toHaveURL(/chip=unpaid/);
  await page.goto("/nominations?window=week");
  await expect(page).toHaveURL(/chip=soon/);
  await page.goto("/nominations?window=month");
  await expect(page).toHaveURL(/tab=calendar/);
});

test("empty, loading, and error states", async ({ page }) => {
  await ready(page);
  await install(page, "empty");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=mine");
  await expect(page.getByRole("heading", { name: "No nominations yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse Stakes" })).toBeVisible();
  await expect(page.locator(".nom-skel")).toHaveCount(0);

  await install(page, "slow");
  await page.goto("/nominations");
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Shop" })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);

  await install(page, "error");
  await page.goto("/nominations?tab=calendar");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("throttled phone profile stays inside the time budget", async ({ page }) => {
  test.setTimeout(90_000);
  await ready(page);
  await install(page, "empty");
  const client = await page.context().newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
    latency: 150,
  });
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const measure = async (label: string) => {
    const paint = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
      return { fcp, interactive: nav ? nav.domInteractive : null, cls: (window as unknown as { __cls?: number }).__cls ?? 0 };
    });
    console.log(`PERF ${label} ${JSON.stringify(paint)}`);
    expect(paint.fcp ?? 9999).toBeLessThan(2500);
    expect(paint.interactive ?? 9999).toBeLessThan(2500);
    expect(paint.cls).toBeLessThan(0.1);
    return paint;
  };
  await page.addInitScript(() => {
    const target = window as unknown as { __cls: number };
    target.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
        if (!shift.hadRecentInput) target.__cls += shift.value ?? 0;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  await measure("shop");
  await page.getByRole("tab", { name: "Reminders" }).click();
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();
  const started = await page.evaluate(() => performance.now());
  await page.getByRole("tab", { name: "Shop" }).click();
  await expect(page.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  const elapsed = await page.evaluate((start) => performance.now() - start, started);
  console.log(`PERF cached-tab-switch-ms ${elapsed.toFixed(1)}`);
  expect(elapsed).toBeLessThan(300);
  for (const tab of ["My nominations", "Calendar", "Reminders"] as const) {
    const start = await page.evaluate(() => performance.now());
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    const ms = await page.evaluate((stamp) => performance.now() - stamp, start);
    console.log(`PERF first-open ${tab} ${ms.toFixed(1)}`);
    expect(ms).toBeLessThan(2500);
  }
  await page.goto("/nominations/races/champ");
  await expect(page.getByRole("heading", { name: "Champion of Champions" })).toBeVisible({ timeout: 40_000 });
  await measure("race");
});

test("targets, overflow, and keyboard order", async ({ page }) => {
  await ready(page);
  await install(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/nominations?tab=mine");
    await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const small = await page.locator(".nom button, .nom a.nom-btn, .nom a.nom-link").evaluateAll((elements) =>
      elements
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && box.height < 44;
        })
        .map((element) => (element.textContent ?? "").trim().slice(0, 40)),
    );
    expect(small).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "My nominations" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Calendar" })).toBeFocused();
  await expect(page).toHaveURL(/tab=calendar/);
});
