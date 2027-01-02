import { expect, test, type Page } from "@playwright/test";
import { todayISO, shiftDate } from "../src/components/racing/format";

const user = {
  id: "u-qa-data",
  email: "jason@stayblz.com",
  name: "Jason Berry",
  role: "admin",
  username: "jason",
  displayName: "Jason Berry",
};

function meeting(date: string, track: string, slug: string, races = 1) {
  return {
    date,
    raceCode: "gallops",
    timezone: "America/New_York",
    track,
    slug,
    country: "us",
    abandoned: false,
    races: Array.from({ length: races }, (_, index) => ({
      number: index + 1,
      name: index === 0 ? "Maiden Optional Claiming" : `Race ${index + 1}`,
      distance: "6f",
      raceClass: "MSW",
      abandoned: false,
      startTime: `${date}T18:00:00Z`,
      timezone: "America/New_York",
      runners: 8,
    })),
  };
}

async function mock(page: Page, options?: { meetingsDelayMs?: number; meetingsStatus?: number; hangBriefing?: boolean; onBriefing?: () => void }) {
  await page.addInitScript((u) => {
    localStorage.setItem("stayblz.token", "dev-token");
    localStorage.setItem("stayblz.sessionHint", "in");
    localStorage.setItem("stayblz.userSnapshot", JSON.stringify(u));
    localStorage.setItem("stayblz.theme", "light");
    if (!sessionStorage.getItem("stayblz.qa.ready")) sessionStorage.setItem("stayblz.qa.ready", "1");
  }, user);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/features") return json({ entriesAhead: true });
    if (path === "/api/ai/status") {
      return json({
        available: true,
        configured: true,
        subscribed: true,
        complimentary: true,
        hasConsent: true,
        hasPaymentMethod: true,
        consentVersion: "2026-12-18",
      });
    }
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      if (options?.meetingsDelayMs) await new Promise((resolve) => setTimeout(resolve, options.meetingsDelayMs));
      if (options?.meetingsStatus) return json({ error: "busy" }, options.meetingsStatus);
      const from = url.searchParams.get("from") ?? todayISO();
      const to = url.searchParams.get("to") ?? from;
      const meetings = [];
      for (let date = from; date <= to; date = shiftDate(date, 1)) {
        const count = date === shiftDate(todayISO(), 1) ? (from === to ? 11 : 8) : 1;
        for (let i = 0; i < count; i++) meetings.push(meeting(date, i === 0 && date === shiftDate(todayISO(), -1) ? "Belmont Park" : `Track ${date} ${i}`, i === 0 && date === shiftDate(todayISO(), -1) ? "belmont-park" : `track-${date}-${i}`));
      }
      const yesterday = shiftDate(todayISO(), -1);
      if (from <= yesterday && to >= yesterday && !meetings.some((row) => row.slug === "belmont-park")) {
        meetings.push(meeting(yesterday, "Belmont Park", "belmont-park"));
      }
      return json({ from, to, partial: false, meetings });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return json({
        form: {
          date: url.searchParams.get("date"),
          track: "Belmont Park",
          raceNumber: 1,
          raceName: "Maiden Optional Claiming",
          distance: "6f",
          raceClass: "MSW",
          abandoned: false,
          startTime: `${url.searchParams.get("date")}T18:00:00Z`,
          timezone: "America/New_York",
          prizeMoney: "75000",
          numberOfRunners: 8,
          runners: [],
        },
        predictions: null,
        results: null,
      });
    }
    if (path === "/api/ai/race-briefing") {
      options?.onBriefing?.();
      if (options?.hangBriefing) return new Promise(() => undefined);
      return json({ title: "Race overview", summary: "A short briefing.", sections: [] });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
}

test("SB-046: setting To to the next days keeps From, and a day change shows loading", async ({ page }) => {
  const today = todayISO();
  const from = shiftDate(today, -1);
  const to = shiftDate(today, 2);
  await mock(page, { meetingsDelayMs: 800 });
  await page.goto(`/stayblz-data?from=${from}&to=${from}`);
  await expect(page.getByRole("textbox", { name: "From", exact: true })).toHaveValue(from);
  await page.getByRole("textbox", { name: "To", exact: true }).fill(to);
  await expect(page.getByRole("textbox", { name: "From", exact: true })).toHaveValue(from);
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveValue(to);
  await expect(page).toHaveURL(new RegExp(`from=${from}.*to=${to}|to=${to}.*from=${from}`));

  await page.goto("/stayblz-data");
  await expect(page.getByText("Loading meetings…")).toHaveCount(0, { timeout: 8_000 });
  await page.locator(".sd-ff-pill").nth(1).click();
  await expect(page.getByText("Loading meetings…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
});

test("SB-047: a meeting and race link opens the race dialog", async ({ page }) => {
  const day = shiftDate(todayISO(), -1);
  await mock(page);
  await page.goto(`/stayblz-data?meeting=${day}-gallops-us-belmont-park&race=1`);
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("dialog").getByText("Maiden Optional Claiming")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
});

test("SB-043: a hung Briefing tab stops and offers Retry", async ({ page }) => {
  test.setTimeout(70_000);
  const day = todayISO();
  let briefingPosts = 0;
  await mock(page, { hangBriefing: true, onBriefing: () => { briefingPosts += 1; } });
  await page.goto(`/stayblz-data?meeting=${day}-gallops-us-track-${day}-0&race=1`);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 8_000 });
  await dialog.getByRole("button", { name: "Briefing" }).click();
  await expect(dialog.getByText("Loading the race briefing…")).toBeVisible({ timeout: 8_000 });
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 25_000 });
  await expect(dialog.getByText("Loading the race briefing…")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  const postsBeforeRetry = briefingPosts;
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByText("Loading the race briefing…")).toBeVisible({ timeout: 8_000 });
  await expect.poll(() => briefingPosts).toBeGreaterThan(postsBeforeRetry);
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 25_000 });
  await expect(dialog.getByText("Loading the race briefing…")).toHaveCount(0);
});

test("SB-056: /account stays up when the saved profile has a bad roles field", async ({ page }) => {
  const bad = {
    ...user,
    profile: { firstName: "Jason", lastName: "Berry", communityRoles: "owner", city: "Denver" },
  };
  await page.addInitScript((u) => {
    localStorage.setItem("stayblz.token", "dev-token");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(u));
    localStorage.setItem("stayblz.theme", "light");
  }, bad);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: bad });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText("Jason Berry").first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText("Jason Berry").first()).toBeVisible();
});

test("a meetings 502 keeps the cached list and does not open the error boundary", async ({ page }) => {
  await mock(page);
  await page.goto("/stayblz-data");
  await expect(page.getByText(/Track /).first()).toBeVisible({ timeout: 8_000 });
  await page.unroute("**/api/**");
  await mock(page, { meetingsStatus: 502 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText(/Track /).first()).toBeVisible();
});
