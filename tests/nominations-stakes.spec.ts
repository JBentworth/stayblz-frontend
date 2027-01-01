import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = ["/opt/cursor/artifacts", "/cursor/stores/self/nominations-search"];
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function denverPlus(days: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(read("year"), read("month") - 1, read("day") + days)).toISOString().slice(0, 10);
}

const due = denverPlus(12);

function race(partial: Record<string, unknown>) {
  return {
    year: 2027,
    grade: "",
    sexes: [],
    ageMin: null,
    ageMax: null,
    purseAddedCents: null,
    purseEstimatedCents: null,
    formUrl: "",
    eligibility: { breed: partial.breed, sexes: partial.sexes ?? [] },
    ...partial,
  };
}

const races = [
  race({
    id: "champ",
    name: "Champion of Champions",
    breed: "quarter_horse",
    grade: "G1",
    state: "CA",
    purseCents: 200000000,
    distance: "440 yards",
    age: { min: 3 },
    sex: [],
    summary: "3 & up",
    formUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
    officialPageUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
    trialsText: "Trials: April 26, 2026",
    finalsText: "Friday July 24, 2026",
    eligibilityNote: "Open to nominated horses, 3-year-olds and up.",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: due, amountCents: 250000 },
    deadlines: [
      { id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: due, amountCents: 250000 },
      { id: "d1b", kind: "original_nomination", label: "Original nomination", dueOn: denverPlus(4), amountCents: 50000, dueNote: "Postmark" },
      { id: "d1c", kind: "sustaining", label: "Second sustaining", dueOn: denverPlus(40), amountCents: 250000 },
      { id: "d1d", kind: "entry", label: "Entry fee", dueOn: denverPlus(80), amountCents: 100000 },
    ],
  }),
  race({
    id: "champ-2026",
    name: "Champion of Champions",
    year: 2026,
    breed: "quarter_horse",
    grade: "G1",
    state: "CA",
    purseCents: 200000000,
    distance: "440 yards",
    trialsText: "Trials: TBA",
    finalsText: "",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d1y", kind: "sustaining", label: "Sustaining payment", dueOn: denverPlus(2), amountCents: 250000 },
  }),
  race({
    id: "ed-burke",
    name: "Ed Burke Memorial",
    breed: "quarter_horse",
    state: "CA",
    purseEstimatedCents: 15000000,
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d2", kind: "original_nomination", label: "Original nomination", dueOn: denverPlus(20), amountCents: 50000 },
  }),
  race({
    id: "heritage",
    name: "Heritage Place Futurity",
    breed: "quarter_horse",
    state: "OK",
    track: { id: "rp", name: "Remington Park", slug: "remington-park", state: "OK" },
    nextDeadline: { id: "d3", kind: "sustaining", label: "Sustaining payment", dueOn: denverPlus(30), amountCents: 40000 },
  }),
  race({
    id: "derby",
    name: "Kentucky Derby",
    breed: "thoroughbred",
    grade: "G1",
    state: "KY",
    purseAddedCents: 500000000,
    formUrl: "https://www.churchilldowns.com/",
    track: { id: "cd", name: "Churchill Downs", slug: "churchill-downs", state: "KY" },
    nextDeadline: { id: "d4", kind: "sustaining", label: "Sustaining payment", dueOn: denverPlus(40), amountCents: 2500000 },
  }),
  race({
    id: "unset",
    name: "Unsorted Stakes",
    breed: "",
    eligibility: { breed: null },
    state: "CA",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d5", kind: "sustaining", label: "Sustaining payment", dueOn: due, amountCents: 10000 },
  }),
];

const seedForm = "https://www.aqha.com/documents/seed-form.pdf";

async function install(page: Page, options: { horses?: { breed: string }[]; pay?: boolean; seed?: boolean } = {}) {
  const user = {
    id: USER,
    username: "owner",
    displayName: "Example Owner",
    role: "member",
    platformRole: "member",
    emailVerified: true,
    profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
    preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
  };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({ nominationsCalendar: true, nominationsBulkVerify: false, nominationPay: options.pay === true });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/community/me") return json({ person: { id: USER, name: "Example Owner" }, settings: {} });
    if (path === `/api/community/people/${USER}/horses`) return json({ horses: options.horses ?? [], restricted: false });
    if (path === "/api/nominations/filters") return json({ states: [], tracks: [], unmapped: [], unsetBreed: 2 });
    if (path === "/api/nominations/my-schedule") {
      if (options.seed && !url.searchParams.get("window")) {
        return json({
          items: [{
            raceId: "seed-race",
            raceName: "Canterbury Park QH Derby",
            deadlineId: "seed-due",
            label: "Sustaining payment",
            seedOnly: true,
            formUrl: seedForm,
            eligibleHorses: [{ id: "horse-1", name: "Fast Colt", status: "eligible" }],
            count: 1,
          }],
        });
      }
      return json({ items: [] });
    }
    if (path.includes("/deadlines/seed-due/reminders") && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { daysBefore?: number };
      return json({ reminder: { id: "rem-1", daysBefore: body.daysBefore ?? 14, remindAt: "2026-04-17T15:00:00.000Z" } });
    }
    if (path.includes("/deadlines/seed-due/reminders")) return json({ reminders: [] });
    if (path === "/api/nominations/reminders") return json({ enabled: true, daysBefore: [14, 7, 1] });
    if (path === "/api/nominations/races") {
      const breed = url.searchParams.get("breed") ?? "";
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const list = races.filter((item) => {
        const marked = item.eligibility && "breed" in (item.eligibility as object) ? (item.eligibility as { breed?: string | null }).breed : item.breed;
        if (breed && marked !== breed) return false;
        if (q && !`${item.name} ${item.track && typeof item.track === "object" ? (item.track as { name: string }).name : ""}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const seedCard = options.seed
        ? [race({
            id: "seed-race",
            name: "Canterbury Park QH Derby",
            breed: "quarter_horse",
            seedOnly: true,
            formUrl: seedForm,
            state: "MN",
            distance: "400 yards",
            summary: "3 & up",
            purseAddedCents: 5000000,
            track: { id: "cp", name: "Canterbury Park", slug: "canterbury-park", state: "MN" },
            eligibility: { breed: "quarter_horse", sexes: [], summary: "3 & up" },
            nextDeadline: { id: "seed-due", kind: "sustaining", label: "Sustaining payment", dueOn: due, amountCents: 15000 },
          })]
        : [];
      const shown = [...list, ...seedCard];
      return json({ total: shown.length, races: shown, items: [] });
    }
    if (path === "/api/nominations/races/seed-race") {
      return json({
        race: {
          id: "seed-race",
          name: "Canterbury Park QH Derby",
          year: 2027,
          seedOnly: true,
          trackName: "Canterbury Park",
          track: { id: "cp", name: "Canterbury Park", slug: "canterbury-park", state: "MN" },
          state: "MN",
          distance: "400 yards",
          summary: "3 & up",
          eligibility: { breed: "quarter_horse", sexes: [], ageMin: 3, ageMax: null, summary: "3 & up" },
          purseAddedCents: 5000000,
          formUrl: seedForm,
          deadlines: [{ id: "seed-due", label: "Sustaining payment", kind: "sustaining", dueOn: due, amountCents: 15000 }],
        },
      });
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
          eligibilityNote: "Open to nominated horses, 3-year-olds and up.",
          trialsText: "Trials: April 26, 2026",
          finalsText: "Friday July 24, 2026",
          eligibility: { breed: "quarter_horse", sexes: [], ageMin: 3, ageMax: null, summary: "3 & up" },
          purseAddedCents: 200000000,
          formUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
          sourceLabel: "Los Alamitos",
          sourceUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
          lastVerifiedOn: "2026-12-01",
          deadlines: [
            {
              id: "d1",
              label: "Sustaining payment",
              kind: "sustaining",
              dueOn: due,
              amountCents: 250000,
              basis: "postmark",
              formUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
              sourceLabel: "Los Alamitos",
              sourceUrl: "https://www.losalamitos.com/Racing/Stakes.aspx",
              lastVerifiedOn: "2026-12-01",
            },
          ],
        },
      });
    }
    return json({});
  });
}

async function shot(page: Page, name: string) {
  for (const dir of shots) mkdirSync(dir, { recursive: true });
  await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar");
    if (bar instanceof HTMLElement) bar.style.visibility = "hidden";
  });
  const target = page.locator(".nom");
  await expect(target).toBeVisible();
  for (const dir of shots) await target.screenshot({ path: `${dir}/${name}.png` });
  await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar");
    if (bar instanceof HTMLElement) bar.style.visibility = "";
  });
}

async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
}

test("stakes stay split by breed and a stake is three taps", async ({ page }) => {
  await ready(page);
  await install(page, { pay: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations");
  await expect(page.getByRole("tab", { name: "Shop" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quarter Horse" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/breed=quarter_horse/);
  await expect(page.getByText("Champion of Champions").first()).toBeVisible();
  await expect(page.getByText("2027").first()).toBeVisible();
  await expect(page.getByText("$2,000,000 added").first()).toBeVisible();
  await expect(page.getByText("Trials: April 26, 2026").first()).toBeVisible();
  await expect(page.getByText("Kentucky Derby")).toHaveCount(0);
  await expect(page.getByText("Unsorted Stakes")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Featured stakes" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, "nominations-stakes-qh-390");

  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-stakes-qh-1440");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Thoroughbred" }).click();
  await expect(page).toHaveURL(/breed=thoroughbred/);
  await expect(page.getByText("Kentucky Derby").first()).toBeVisible();
  await expect(page.getByText("Champion of Champions")).toHaveCount(0);
  const stored = await page.evaluate(() => localStorage.getItem("stayblz.nominations.breed"));
  expect(stored).toBe("thoroughbred");
  await shot(page, "nominations-stakes-tb-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-stakes-tb-1440");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Quarter Horse" }).click();
  await page.getByRole("button", { name: /Los Alamitos/ }).click();
  await expect(page.getByRole("link", { name: "Champion of Champions" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "2026 stakes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2027 stakes" })).toBeVisible();
  await expect(page.getByText("Trials: TBA")).toBeVisible();
  await expect(page.getByText("Friday, July 24, 2026")).toBeVisible();
  await expect(page.getByText("Open to nominated horses, 3-year-olds and up.").first()).toBeVisible();
  await expect(page.getByText("Heritage Place Futurity")).toHaveCount(0);
  await page.getByRole("button", { name: "+1 more" }).click();
  await expect(page.getByText("Entry fee")).toBeVisible();
  await shot(page, "nominations-stakes-track-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-stakes-track-1440");
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("region", { name: "2027 stakes" }).getByRole("link", { name: "View details" }).first().click();
  await expect(page).toHaveURL(/\/nominations\/races\/champ$/);
  await expect(page.getByRole("heading", { level: 1, name: "Champion of Champions" })).toBeVisible();
  await expect(page.getByText("2027").first()).toBeVisible();
  await expect(page.getByText("$2,000,000")).toBeVisible();
  await expect(page.getByText("Sustaining due in 12 days")).toBeVisible();
  await expect(page.getByText("3 & up · 440 yds")).toBeVisible();
  await expect(page.getByText("Trials: April 26, 2026")).toBeVisible();
  await expect(page.getByText("Friday, July 24, 2026")).toBeVisible();
  await expect(page.getByText("Open to nominated horses, 3-year-olds and up.")).toBeVisible();
  await expect(page.getByText("Colt, Gelding")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Nominate & pay" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay", exact: true })).toHaveClass(/nom-btn-quiet/);
  await expect(page.getByText("example.com")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const clearsNav = await page.evaluate(() => {
    const last = document.querySelector(".nom")?.lastElementChild;
    const bar = document.querySelector(".gx-tabbar");
    if (!(last instanceof HTMLElement) || !(bar instanceof HTMLElement)) return false;
    return last.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1;
  });
  expect(clearsNav).toBe(true);
  await expect(page.locator(".nom select, .nom input[type='checkbox']")).toHaveCount(0);
  await shot(page, "nominations-stakes-race-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-stakes-race-1440");
});

test("a seed-only race opens the official form and still adds a reminder", async ({ page }) => {
  await ready(page);
  await install(page, { pay: true, seed: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse&track=canterbury-park");
  const form = page.getByRole("link", { name: "Nominate on official form" }).first();
  await expect(form).toBeVisible();
  await expect(form).toHaveAttribute("href", seedForm);
  await expect(form).toHaveAttribute("target", "_blank");
  const height = await form.evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
  await page.getByRole("link", { name: "Canterbury Park QH Derby" }).click();
  await expect(page.getByRole("heading", { name: "Canterbury Park QH Derby" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nominate on official form" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nominate & pay" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Pay", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mail it for me" })).toHaveCount(0);
  await page.getByRole("button", { name: "Add reminder" }).click();
  await page.getByRole("button", { name: "14 days" }).click();
  await expect(page.getByText("14 days before")).toBeVisible();
});

test("a thoroughbred stable opens on Thoroughbred stakes", async ({ page }) => {
  await ready(page);
  await install(page, { horses: [{ breed: "Thoroughbred" }, { breed: "Thoroughbred" }] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?view=stakes");
  await expect(page.getByRole("button", { name: "Thoroughbred" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Kentucky Derby").first()).toBeVisible();
});

test("an empty stakes search offers to clear the filters", async ({ page }) => {
  await ready(page);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?view=stakes&breed=quarter_horse&q=zzzz-not-a-stake");
  await expect(page.getByRole("heading", { name: "No Quarter Horse stakes match this search" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await shot(page, "nominations-stakes-empty-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-stakes-empty-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".nom-stakes").getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText("Champion of Champions").first()).toBeVisible();
});

test("shop cards stay inside the viewport at phone and desktop widths", async ({ page }) => {
  await ready(page);
  await install(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/nominations?tab=shop&breed=quarter_horse&state=CA&track=los-alamitos");
    await expect(page.getByText("Champion of Champions").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow at ${width}px`).toBeLessThanOrEqual(1);
    const taps = await page.locator(".nom-stake-card .nom-btn, .nom-stake-card a.nom-btn").evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().height),
    );
    expect(taps.every((height) => height >= 44)).toBe(true);
  }
});
